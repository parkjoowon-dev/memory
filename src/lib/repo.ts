import "server-only";
import type postgres from "postgres";
import { db, SCHEMA } from "./db";
import { addDays, isLearned, srsNext } from "./srs";
import type {
  Card,
  Category,
  CardInput,
  DeckDetail,
  DeckInput,
  DeckMeta,
  DeckSummary,
  Progress,
  ProgressEvent,
  ResultRecord,
  ReviewCard,
  StatsResponse,
  TodayResponse,
} from "./types";

type Sql = postgres.Sql | postgres.TransactionSql;
const t = (sql: Sql, name: string) => sql(`${SCHEMA}.${name}`);

export const LIMITS = {
  title: 100,
  label: 20,
  description: 500,
  front: 500,
  back: 1000,
  note: 1000,
  cards: 500,
};

interface DeckRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  front_label: string;
  back_label: string;
  front_lang: string;
  back_lang: string;
  is_public: boolean;
  category_id: string | null;
  study_date: Date | string | null;
  created_at: Date;
  updated_at: Date;
}

const toMeta = (r: DeckRow): DeckMeta => ({
  id: r.id,
  ownerId: r.owner_id,
  title: r.title,
  description: r.description,
  frontLabel: r.front_label,
  backLabel: r.back_label,
  frontLang: r.front_lang ?? "auto",
  backLang: r.back_lang ?? "auto",
  isPublic: r.is_public,
  categoryId: r.category_id ?? null,
  studyDate: dateStr(r.study_date) ?? kstToday(),
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

/** 한국 시간 기준 오늘 (YYYY-MM-DD) */
export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const dateStr = (d: Date | string | null | undefined) =>
  d == null ? null : typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
const validDate = (s: unknown) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) ? s : null;

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

const cut = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);
const lang = (s: unknown) => (typeof s === "string" && /^(auto|none|[a-z]{2,3}-[A-Z]{2})$/.test(s) ? s : "auto");

export function cleanDeck(input: DeckInput) {
  const cards = (input.cards ?? [])
    .map((c) => ({
      id: c.id && isUuid(c.id) ? c.id : undefined,
      front: cut(c.front, LIMITS.front),
      back: cut(c.back, LIMITS.back),
      note: cut(c.note, LIMITS.note),
    }))
    .filter((c) => c.front && c.back)
    .slice(0, LIMITS.cards);
  return {
    title: cut(input.title, LIMITS.title) || "제목 없는 세트",
    description: cut(input.description, LIMITS.description),
    frontLabel: cut(input.frontLabel, LIMITS.label) || "앞면",
    frontLang: lang(input.frontLang),
    backLang: lang(input.backLang),
    backLabel: cut(input.backLabel, LIMITS.label) || "뒷면",
    isPublic: !!input.isPublic,
    categoryId: typeof input.categoryId === "string" && isUuid(input.categoryId) ? input.categoryId : null,
    studyDate: validDate(input.studyDate) ?? kstToday(),
    cards,
  };
}

async function summaries(sql: Sql, rows: DeckRow[], userId: string | null): Promise<DeckSummary[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const counts = await sql<{ deck_id: string; n: number }[]>`
    select deck_id, count(*)::int as n from ${t(sql, "cards")} where deck_id = any(${ids}::uuid[]) group by deck_id`;
  const known = userId
    ? await sql<{ deck_id: string; n: number }[]>`
        select deck_id, count(*)::int as n from ${t(sql, "card_progress")}
        where user_id = ${userId} and deck_id = any(${ids}::uuid[]) and known group by deck_id`
    : [];
  const cm = new Map(counts.map((c) => [c.deck_id, c.n]));
  const km = new Map(known.map((c) => [c.deck_id, c.n]));
  return rows.map((r) => ({ ...toMeta(r), cardCount: cm.get(r.id) ?? 0, knownCount: km.get(r.id) ?? 0 }));
}

export async function listMyDecks(userId: string): Promise<DeckSummary[]> {
  const sql = await db();
  const rows = await sql<DeckRow[]>`
    select * from ${t(sql, "decks")} where owner_id = ${userId} order by updated_at desc`;
  return summaries(sql, rows, userId);
}

export async function listPublicDecks(userId: string | null, limit = 30): Promise<DeckSummary[]> {
  const sql = await db();
  const rows = await sql<DeckRow[]>`
    select * from ${t(sql, "decks")}
    where is_public ${userId ? sql`and owner_id <> ${userId}` : sql``}
    order by updated_at desc limit ${limit}`;
  return summaries(sql, rows, userId);
}

/** 볼 수 있는 세트만 돌려준다 (내 것 또는 공개). 없으면 null */
export async function getDeck(id: string, userId: string | null): Promise<DeckDetail | null> {
  if (!isUuid(id)) return null;
  const sql = await db();
  const [row] = await sql<DeckRow[]>`select * from ${t(sql, "decks")} where id = ${id}`;
  if (!row) return null;
  const isOwner = !!userId && row.owner_id === userId;
  if (!isOwner && !row.is_public) return null;
  const cards = await sql<Card[]>`
    select id, front, back, note, position from ${t(sql, "cards")} where deck_id = ${id} order by position, created_at`;
  let progress: Progress[] = [];
  if (userId) {
    const rows = await sql<
      { card_id: string; known: boolean; correct_count: number; wrong_count: number; last_correct: boolean | null; updated_at: Date }[]
    >`select card_id, known, correct_count, wrong_count, last_correct, updated_at
      from ${t(sql, "card_progress")} where user_id = ${userId} and deck_id = ${id}`;
    progress = rows.map((r) => ({
      cardId: r.card_id,
      known: r.known,
      correctCount: r.correct_count,
      wrongCount: r.wrong_count,
      lastCorrect: r.last_correct,
      updatedAt: r.updated_at.toISOString(),
    }));
  }
  const categoryPath = isOwner && row.category_id ? await categoryPathOf(sql, userId!, row.category_id) : [];
  return { ...toMeta(row), cards: [...cards], progress, isOwner, categoryPath };
}

async function writeCards(sql: Sql, deckId: string, cards: CardInput[]) {
  // 남길 카드 id 를 빼고 지운 뒤, 있는 것은 고치고 없는 것은 넣는다 (진도 기록 보존)
  const keep = cards.map((c) => c.id).filter((x): x is string => !!x);
  await sql`delete from ${t(sql, "cards")} where deck_id = ${deckId} and not (id = any(${keep}::uuid[]))`;
  for (const [i, c] of cards.entries()) {
    if (c.id) {
      const r = await sql`
        update ${t(sql, "cards")} set front = ${c.front}, back = ${c.back}, note = ${c.note ?? ""}, position = ${i}
        where id = ${c.id} and deck_id = ${deckId}`;
      if (r.count > 0) continue;
    }
    await sql`
      insert into ${t(sql, "cards")} (deck_id, front, back, note, position)
      values (${deckId}, ${c.front}, ${c.back}, ${c.note ?? ""}, ${i})`;
  }
}

export async function createDeck(userId: string, input: DeckInput): Promise<string> {
  const v = cleanDeck(input);
  const sql = await db();
  return sql.begin(async (tx) => {
    const categoryId = await ownCategory(tx, userId, v.categoryId);
    const [row] = await tx<{ id: string }[]>`
      insert into ${t(tx, "decks")} (owner_id, title, description, front_label, back_label, front_lang, back_lang, is_public, category_id, study_date)
      values (${userId}, ${v.title}, ${v.description}, ${v.frontLabel}, ${v.backLabel}, ${v.frontLang}, ${v.backLang}, ${v.isPublic}, ${categoryId}, ${v.studyDate})
      returning id`;
    await writeCards(tx, row.id, v.cards.map((c) => ({ front: c.front, back: c.back, note: c.note })));
    return row.id;
  });
}

/** 주인만 고칠 수 있다. 성공하면 true */
export async function updateDeck(userId: string, id: string, input: DeckInput): Promise<boolean> {
  if (!isUuid(id)) return false;
  const v = cleanDeck(input);
  const sql = await db();
  return sql.begin(async (tx) => {
    const categoryId = await ownCategory(tx, userId, v.categoryId);
    const r = await tx`
      update ${t(tx, "decks")} set title = ${v.title}, description = ${v.description},
        front_label = ${v.frontLabel}, back_label = ${v.backLabel}, front_lang = ${v.frontLang}, back_lang = ${v.backLang},
        is_public = ${v.isPublic}, category_id = ${categoryId}, study_date = ${v.studyDate}, updated_at = now()
      where id = ${id} and owner_id = ${userId}`;
    if (r.count === 0) return false;
    await writeCards(tx, id, v.cards);
    return true;
  });
}

export async function deleteDeck(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const sql = await db();
  const r = await sql`delete from ${t(sql, "decks")} where id = ${id} and owner_id = ${userId}`;
  return r.count > 0;
}

/** 기록 하나를 반영: 기존 통계 + 간격 반복 단계 + 날짜별 학습 기록 */
async function applyEvent(tx: postgres.TransactionSql, userId: string, deckId: string, e: ProgressEvent, today: string) {
  if (e.type === "clear") {
    await tx`update ${t(tx, "card_progress")} set last_correct = null, updated_at = now()
             where user_id = ${userId} and card_id = ${e.cardId}`;
    return;
  }
  // known(넘기기 알아요/몰라요)도 맞힘/틀림으로 본다
  const correct = e.type === "answer" ? e.correct : e.value;
  const [cur] = await tx<{ box: number; due_date: Date | string | null; last_reviewed: Date | string | null; known: boolean }[]>`
    select box, due_date, last_reviewed, known from ${t(tx, "card_progress")}
    where user_id = ${userId} and card_id = ${e.cardId} for update`;
  const next = srsNext(
    { box: cur?.box ?? 0, dueDate: dateStr(cur?.due_date), lastReviewed: dateStr(cur?.last_reviewed) },
    correct,
    today,
  );
  // "외움": 넘기기에서 직접 표시한 값, 아니면 3단계 이상이면 외운 것으로
  const known = e.type === "known" ? e.value : correct ? (cur?.known ?? false) || isLearned(next.box) : false;
  const answer = e.type === "answer" ? e.correct : null;
  await tx`
    insert into ${t(tx, "card_progress")} as p
      (user_id, card_id, deck_id, known, correct_count, wrong_count, last_correct,
       box, due_date, last_reviewed, first_reviewed, review_count)
    values (${userId}, ${e.cardId}, ${deckId}, ${known},
            ${correct ? 1 : 0}, ${correct ? 0 : 1}, ${answer},
            ${next.box}, ${next.dueDate}, ${next.lastReviewed}, ${today}, 1)
    on conflict (user_id, card_id) do update set
      known = ${known},
      correct_count = p.correct_count + ${correct ? 1 : 0},
      wrong_count = p.wrong_count + ${correct ? 0 : 1},
      last_correct = coalesce(${answer}::boolean, p.last_correct),
      box = ${next.box}, due_date = ${next.dueDate}, last_reviewed = ${next.lastReviewed},
      first_reviewed = coalesce(p.first_reviewed, ${today}),
      review_count = p.review_count + 1,
      updated_at = now()`;
  await tx`
    insert into ${t(tx, "study_log")} as l (user_id, day, reviews, correct) values (${userId}, ${today}, 1, ${correct ? 1 : 0})
    on conflict (user_id, day) do update set reviews = l.reviews + 1, correct = l.correct + ${correct ? 1 : 0}`;
}

export async function applyProgress(userId: string, deckId: string, events: ProgressEvent[]) {
  if (!isUuid(deckId)) return;
  const sql = await db();
  // 볼 수 있는 세트의 카드에만 기록한다
  const deck = await getDeck(deckId, userId);
  if (!deck) throw new Error("세트를 찾을 수 없습니다.");
  const valid = new Set(deck.cards.map((c) => c.id));
  const today = kstToday();
  await sql.begin(async (tx) => {
    for (const e of events.slice(0, 500)) if (valid.has(e.cardId)) await applyEvent(tx, userId, deckId, e, today);
  });
}

/** 오늘의 학습: 여러 세트의 카드 결과를 한 번에 (카드마다 세트를 찾아 권한 확인) */
export async function applyReview(userId: string, events: { cardId: string; correct: boolean }[]) {
  const list = events.filter((e) => isUuid(e.cardId) && typeof e.correct === "boolean").slice(0, 500);
  if (!list.length) return 0;
  const sql = await db();
  const rows = await sql<{ id: string; deck_id: string }[]>`
    select c.id, c.deck_id from ${t(sql, "cards")} c join ${t(sql, "decks")} d on d.id = c.deck_id
    where c.id = any(${list.map((e) => e.cardId)}::uuid[]) and (d.owner_id = ${userId} or d.is_public)`;
  const deckOf = new Map(rows.map((r) => [r.id, r.deck_id]));
  const today = kstToday();
  let n = 0;
  await sql.begin(async (tx) => {
    for (const e of list) {
      const deckId = deckOf.get(e.cardId);
      if (!deckId) continue;
      await applyEvent(tx, userId, deckId, { cardId: e.cardId, type: "answer", correct: e.correct }, today);
      n++;
    }
  });
  return n;
}

export async function addResult(userId: string, deckId: string, r: Omit<ResultRecord, "createdAt">) {
  const sql = await db();
  const deck = await getDeck(deckId, userId);
  if (!deck) throw new Error("세트를 찾을 수 없습니다.");
  const n = (x: unknown) => Math.max(0, Math.min(1_000_000, Math.trunc(Number(x) || 0)));
  await sql`
    insert into ${t(sql, "results")} (user_id, deck_id, kind, score, total, correct, seconds, moves)
    values (${userId}, ${deckId}, ${r.kind}, ${n(r.score)}, ${n(r.total)}, ${n(r.correct)}, ${n(r.seconds)}, ${n(r.moves)})`;
}

export async function listResults(userId: string, deckId: string, kind: "exam"): Promise<ResultRecord[]> {
  if (!isUuid(deckId)) return [];
  const sql = await db();
  const rows = await sql<(Omit<ResultRecord, "createdAt"> & { created_at: Date })[]>`
    select kind, score, total, correct, seconds, moves, created_at from ${t(sql, "results")}
    where user_id = ${userId} and deck_id = ${deckId} and kind = ${kind}
    order by created_at desc limit 30`;
  return rows.map(({ created_at, ...r }) => ({ ...r, createdAt: created_at.toISOString() })).reverse();
}

/** 하루 AI 추출 횟수 제한. 쓸 수 있으면 횟수를 올리고 true */
export async function takeAiQuota(userId: string, limit: number): Promise<{ ok: boolean; used: number }> {
  const sql = await db();
  const [r] = await sql<{ count: number }[]>`
    insert into ${t(sql, "ai_usage")} as u (user_id, day, count)
    values (${userId}, (now() at time zone 'Asia/Seoul')::date, 1)
    on conflict (user_id, day) do update set count = u.count + 1
      where u.count < ${limit}
    returning count`;
  if (r) return { ok: true, used: r.count };
  return { ok: false, used: limit };
}

export async function refundAiQuota(userId: string) {
  const sql = await db();
  await sql`update ${t(sql, "ai_usage")} set count = greatest(0, count - 1)
            where user_id = ${userId} and day = (now() at time zone 'Asia/Seoul')::date`;
}

// ---------------- 카테고리 (개인별 폴더) ----------------

export const CATEGORY_LIMITS = { name: 30, depth: 6, count: 300 };

/** 내 카테고리면 그 id, 아니면 null */
async function ownCategory(sql: Sql, userId: string, id: string | null): Promise<string | null> {
  if (!id) return null;
  const [r] = await sql<{ id: string }[]>`select id from ${t(sql, "categories")} where id = ${id} and owner_id = ${userId}`;
  return r?.id ?? null;
}

async function categoryPathOf(sql: Sql, userId: string, id: string): Promise<Category[]> {
  const rows = await sql<{ id: string; parent_id: string | null; name: string; depth: number }[]>`
    with recursive up as (
      select id, parent_id, name, 0 as depth from ${t(sql, "categories")} where id = ${id} and owner_id = ${userId}
      union all
      select c.id, c.parent_id, c.name, up.depth + 1 from ${t(sql, "categories")} c join up on c.id = up.parent_id
      where up.depth < 20
    )
    select * from up order by depth desc`;
  return rows.map((r) => ({ id: r.id, parentId: r.parent_id, name: r.name }));
}

export async function listCategories(userId: string): Promise<Category[]> {
  const sql = await db();
  const rows = await sql<{ id: string; parent_id: string | null; name: string }[]>`
    select id, parent_id, name from ${t(sql, "categories")} where owner_id = ${userId} order by position, name`;
  return rows.map((r) => ({ id: r.id, parentId: r.parent_id, name: r.name }));
}

export async function createCategory(userId: string, name: string, parentId: string | null): Promise<Category> {
  const n = cut(name, CATEGORY_LIMITS.name);
  if (!n) throw new Error("폴더 이름을 적어 주세요.");
  const sql = await db();
  return sql.begin(async (tx) => {
    const [{ count }] = await tx<{ count: number }[]>`select count(*)::int as count from ${t(tx, "categories")} where owner_id = ${userId}`;
    if (count >= CATEGORY_LIMITS.count) throw new Error(`폴더는 ${CATEGORY_LIMITS.count}개까지 만들 수 있어요.`);
    const parent = parentId && isUuid(parentId) ? await ownCategory(tx, userId, parentId) : null;
    if (parent) {
      const path = await categoryPathOf(tx, userId, parent);
      if (path.length >= CATEGORY_LIMITS.depth) throw new Error(`폴더는 ${CATEGORY_LIMITS.depth}단계까지 만들 수 있어요.`);
    }
    const [dup] = await tx`select 1 from ${t(tx, "categories")}
      where owner_id = ${userId} and parent_id is not distinct from ${parent} and name = ${n}`;
    if (dup) throw new Error("같은 곳에 같은 이름의 폴더가 있어요.");
    const [r] = await tx<{ id: string }[]>`
      insert into ${t(tx, "categories")} (owner_id, parent_id, name) values (${userId}, ${parent}, ${n}) returning id`;
    return { id: r.id, parentId: parent, name: n };
  });
}

export async function renameCategory(userId: string, id: string, name: string): Promise<boolean> {
  const n = cut(name, CATEGORY_LIMITS.name);
  if (!n || !isUuid(id)) return false;
  const sql = await db();
  return sql.begin(async (tx) => {
    const [cur] = await tx<{ parent_id: string | null }[]>`select parent_id from ${t(tx, "categories")} where id = ${id} and owner_id = ${userId}`;
    if (!cur) return false;
    const [dup] = await tx`select 1 from ${t(tx, "categories")}
      where owner_id = ${userId} and parent_id is not distinct from ${cur.parent_id} and name = ${n} and id <> ${id}`;
    if (dup) throw new Error("같은 곳에 같은 이름의 폴더가 있어요.");
    const r = await tx`update ${t(tx, "categories")} set name = ${n} where id = ${id} and owner_id = ${userId}`;
    return r.count > 0;
  });
}

/** 폴더를 지운다. 안의 폴더와 세트는 지우지 않고 한 단계 위로 옮긴다 */
export async function deleteCategory(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const sql = await db();
  return sql.begin(async (tx) => {
    const [cur] = await tx<{ parent_id: string | null }[]>`select parent_id from ${t(tx, "categories")} where id = ${id} and owner_id = ${userId}`;
    if (!cur) return false;
    await tx`update ${t(tx, "categories")} set parent_id = ${cur.parent_id} where parent_id = ${id} and owner_id = ${userId}`;
    await tx`update ${t(tx, "decks")} set category_id = ${cur.parent_id} where category_id = ${id} and owner_id = ${userId}`;
    await tx`delete from ${t(tx, "categories")} where id = ${id} and owner_id = ${userId}`;
    return true;
  });
}

// ---------------- 오늘의 학습 · 기록 ----------------

/** 폴더와 그 아래 폴더 id 전부 (내 것만) */
async function folderTree(sql: Sql, userId: string, categoryId: string): Promise<string[]> {
  const rows = await sql<{ id: string }[]>`
    with recursive down as (
      select id, 0 as depth from ${t(sql, "categories")} where id = ${categoryId} and owner_id = ${userId}
      union all
      select c.id, down.depth + 1 from ${t(sql, "categories")} c join down on c.parent_id = down.id where down.depth < 20
    )
    select id from down`;
  return rows.map((r) => r.id);
}

async function streakOf(sql: Sql, userId: string, today: string): Promise<{ streak: number; best: number }> {
  const rows = await sql<{ day: Date | string }[]>`
    select day from ${t(sql, "study_log")} where user_id = ${userId} and reviews > 0 order by day desc limit 400`;
  const days = new Set(rows.map((r) => dateStr(r.day)!));
  // 오늘 아직 안 했으면 어제까지 이어진 것도 연속으로 친다
  let d = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(d)) { streak++; d = addDays(d, -1); }
  const sorted = [...days].sort();
  let best = 0, run = 0, prev = "";
  for (const x of sorted) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  return { streak, best };
}

export async function getToday(
  userId: string,
  opts: { categoryId?: string | null; newLimit?: number; max?: number } = {},
): Promise<TodayResponse> {
  const sql = await db();
  const today = kstToday();
  const newLimit = Math.max(0, Math.min(50, Math.trunc(opts.newLimit ?? 10)));
  const max = Math.max(10, Math.min(300, Math.trunc(opts.max ?? 150)));
  const folders = opts.categoryId && isUuid(opts.categoryId) ? await folderTree(sql, userId, opts.categoryId) : null;
  const inFolder = folders ? sql`and d.owner_id = ${userId} and d.category_id = any(${folders}::uuid[])` : sql``;

  type Row = {
    id: string; front: string; back: string; note: string; deck_id: string; title: string;
    front_label: string; back_label: string; front_lang: string; back_lang: string; box: number | null;
  };
  // 복습할 카드: 복습일이 오늘이거나 지났다 (복습일이 비어 있으면 오늘로 본다)
  const due = await sql<Row[]>`
    select c.id, c.front, c.back, c.note, c.deck_id, d.title, d.front_label, d.back_label, d.front_lang, d.back_lang, p.box
    from ${t(sql, "card_progress")} p
    join ${t(sql, "cards")} c on c.id = p.card_id
    join ${t(sql, "decks")} d on d.id = c.deck_id
    where p.user_id = ${userId} and coalesce(p.due_date, ${today}::date) <= ${today}::date
      and (d.owner_id = ${userId} or d.is_public) ${inFolder}
    order by p.due_date nulls first, p.box
    limit ${max}`;
  const [{ n: introduced }] = await sql<{ n: number }[]>`
    select count(*)::int as n from ${t(sql, "card_progress")} where user_id = ${userId} and first_reviewed = ${today}::date and review_count > 0`;
  const room = Math.max(0, newLimit - introduced);
  // 새 카드: 내 세트에서 아직 한 번도 안 본 카드 — 학습 날짜가 이른 세트, 세트 안 순서대로
  const fresh = room
    ? await sql<Row[]>`
        select c.id, c.front, c.back, c.note, c.deck_id, d.title, d.front_label, d.back_label, d.front_lang, d.back_lang, null::int as box
        from ${t(sql, "cards")} c join ${t(sql, "decks")} d on d.id = c.deck_id
        where d.owner_id = ${userId} ${inFolder}
          and not exists (select 1 from ${t(sql, "card_progress")} p where p.user_id = ${userId} and p.card_id = c.id)
        order by d.study_date, d.created_at, c.position
        limit ${room}`
    : [];
  const toCard = (r: Row, isNew: boolean): ReviewCard => ({
    id: r.id, front: r.front, back: r.back, note: r.note, deckId: r.deck_id, deckTitle: r.title,
    frontLabel: r.front_label, backLabel: r.back_label, frontLang: r.front_lang, backLang: r.back_lang,
    box: isNew ? 0 : Math.max(1, r.box ?? 1), isNew,
  });
  const cards = [...due.map((r) => toCard(r, false)), ...fresh.map((r) => toCard(r, true))];

  // 4지선다 보기용: 나온 세트들의 다른 카드 (세트당 40장까지)
  const deckIds = [...new Set(cards.map((c) => c.deckId))];
  const poolRows = deckIds.length
    ? await sql<{ id: string; front: string; back: string; deck_id: string }[]>`
        select id, front, back, deck_id from (
          select id, front, back, deck_id, row_number() over (partition by deck_id order by random()) as rn
          from ${t(sql, "cards")} where deck_id = any(${deckIds}::uuid[])
        ) x where rn <= 40`
    : [];
  const pools: TodayResponse["pools"] = {};
  for (const r of poolRows) (pools[r.deck_id] ??= []).push({ id: r.id, front: r.front, back: r.back });

  const [log] = await sql<{ reviews: number; correct: number }[]>`
    select reviews, correct from ${t(sql, "study_log")} where user_id = ${userId} and day = ${today}::date`;
  const { streak } = await streakOf(sql, userId, today);
  return {
    cards,
    pools,
    stats: {
      due: due.length,
      newToday: fresh.length,
      newIntroduced: introduced,
      streak,
      todayReviews: log?.reviews ?? 0,
      todayCorrect: log?.correct ?? 0,
    },
  };
}

export async function getStats(userId: string): Promise<StatsResponse> {
  const sql = await db();
  const today = kstToday();
  const from = addDays(today, -29);
  const logs = await sql<{ day: Date | string; reviews: number; correct: number }[]>`
    select day, reviews, correct from ${t(sql, "study_log")} where user_id = ${userId} and day >= ${from}::date order by day`;
  const byDay = new Map(logs.map((l) => [dateStr(l.day)!, l]));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(from, i);
    const l = byDay.get(d);
    return { day: d, reviews: l?.reviews ?? 0, correct: l?.correct ?? 0 };
  });
  const { streak, best } = await streakOf(sql, userId, today);
  // 단계 분포: 내 세트의 카드 + 공부한 공개 세트 카드
  const boxRows = await sql<{ box: number; n: number }[]>`
    select coalesce(p.box, 0) as box, count(*)::int as n
    from ${t(sql, "cards")} c join ${t(sql, "decks")} d on d.id = c.deck_id
    left join ${t(sql, "card_progress")} p on p.card_id = c.id and p.user_id = ${userId}
    where d.owner_id = ${userId} or p.user_id is not null
    group by 1`;
  const boxes: Record<string, number> = { "0": 0, "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
  for (const r of boxRows) boxes[String(r.box)] = r.n;
  const up = await sql<{ day: Date | string; n: number }[]>`
    select coalesce(due_date, ${today}::date) as day, count(*)::int as n from ${t(sql, "card_progress")}
    where user_id = ${userId} and coalesce(due_date, ${today}::date) <= ${addDays(today, 6)}::date
    group by 1`;
  const upMap = new Map(up.map((r) => [dateStr(r.day)!, r.n]));
  // 밀린 복습은 오늘로 합친다
  const overdue = up.filter((r) => dateStr(r.day)! < today).reduce((s, r) => s + r.n, 0);
  const upcoming = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i);
    return { day: d, count: (upMap.get(d) ?? 0) + (i === 0 ? overdue : 0) };
  });
  const [{ n: totalReviews }] = await sql<{ n: number }[]>`
    select coalesce(sum(reviews), 0)::int as n from ${t(sql, "study_log")} where user_id = ${userId}`;
  return {
    days, streak, bestStreak: best, boxes, upcoming,
    totalCards: Object.values(boxes).reduce((a, b) => a + b, 0),
    totalReviews,
  };
}

/** 홈에 띄울 요약 (가벼운 집계만) */
export async function getTodaySummary(userId: string, newLimit = 10) {
  const sql = await db();
  const today = kstToday();
  const [r] = await sql<{ due: number; introduced: number; unseen: number; reviews: number }[]>`
    select
      (select count(*)::int from ${t(sql, "card_progress")} p join ${t(sql, "cards")} c on c.id = p.card_id
         join ${t(sql, "decks")} d on d.id = c.deck_id
         where p.user_id = ${userId} and coalesce(p.due_date, ${today}::date) <= ${today}::date and (d.owner_id = ${userId} or d.is_public)) as due,
      (select count(*)::int from ${t(sql, "card_progress")} where user_id = ${userId} and first_reviewed = ${today}::date and review_count > 0) as introduced,
      (select count(*)::int from ${t(sql, "cards")} c join ${t(sql, "decks")} d on d.id = c.deck_id
         where d.owner_id = ${userId}
           and not exists (select 1 from ${t(sql, "card_progress")} p where p.user_id = ${userId} and p.card_id = c.id)) as unseen,
      (select coalesce(sum(reviews), 0)::int from ${t(sql, "study_log")} where user_id = ${userId} and day = ${today}::date) as reviews`;
  const { streak } = await streakOf(sql, userId, today);
  return { due: r.due, newToday: Math.min(r.unseen, Math.max(0, newLimit - r.introduced)), streak, todayReviews: r.reviews };
}
