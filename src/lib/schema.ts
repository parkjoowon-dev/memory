/**
 * 범용 메모리 게임 테이블. 기존 한자 테이블과 별개의 스키마에 만든다.
 * owner_id / user_id 는 Supabase Auth 의 auth.users.id (uuid).
 * 앱 서버만 postgres 계정으로 접근하므로 RLS 를 켜고 정책을 두지 않아
 * Supabase REST(anon 키)로는 읽고 쓸 수 없게 막는다.
 */
export function schemaSql(schema: string) {
  return `
create schema if not exists ${schema};

create table if not exists ${schema}.decks (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null,
  title        text not null,
  description  text not null default '',
  front_label  text not null default '앞면',
  back_label   text not null default '뒷면',
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists decks_owner_idx on ${schema}.decks (owner_id, updated_at desc);
create index if not exists decks_public_idx on ${schema}.decks (is_public, updated_at desc);

-- 개인별 카테고리(폴더). 폴더 안에 폴더 (예: 5학년 › 1학기 › 영어)
create table if not exists ${schema}.categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null,
  parent_id   uuid references ${schema}.categories(id) on delete set null,
  name        text not null,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists categories_owner_idx on ${schema}.categories (owner_id, parent_id);

create table if not exists ${schema}.cards (
  id          uuid primary key default gen_random_uuid(),
  deck_id     uuid not null references ${schema}.decks(id) on delete cascade,
  front       text not null,
  back        text not null,
  note        text not null default '',
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists cards_deck_idx on ${schema}.cards (deck_id, position);

create table if not exists ${schema}.card_progress (
  user_id        uuid not null,
  card_id        uuid not null references ${schema}.cards(id) on delete cascade,
  deck_id        uuid not null references ${schema}.decks(id) on delete cascade,
  known          boolean not null default false,
  correct_count  integer not null default 0,
  wrong_count    integer not null default 0,
  last_correct   boolean,
  updated_at     timestamptz not null default now(),
  primary key (user_id, card_id)
);
create index if not exists card_progress_deck_idx on ${schema}.card_progress (user_id, deck_id);

create table if not exists ${schema}.results (
  id          bigserial primary key,
  user_id     uuid not null,
  deck_id     uuid not null references ${schema}.decks(id) on delete cascade,
  kind        text not null check (kind in ('exam', 'game')),
  score       integer not null,
  total       integer not null default 0,
  correct     integer not null default 0,
  seconds     integer not null default 0,
  moves       integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists results_user_deck_idx on ${schema}.results (user_id, deck_id, kind, created_at desc);

create table if not exists ${schema}.ai_usage (
  user_id  uuid not null,
  day      date not null,
  count    integer not null default 0,
  primary key (user_id, day)
);

-- 발음 듣기 언어 (auto | none | ko-KR | en-US | ja-JP | zh-CN ...)
alter table ${schema}.decks add column if not exists front_lang text not null default 'auto';
alter table ${schema}.decks add column if not exists back_lang text not null default 'auto';

-- 카테고리·학습 날짜 (일별로 묶어 보기)
alter table ${schema}.decks add column if not exists category_id uuid references ${schema}.categories(id) on delete set null;
alter table ${schema}.decks add column if not exists study_date date;
update ${schema}.decks set study_date = (created_at at time zone 'Asia/Seoul')::date where study_date is null;
create index if not exists decks_category_idx on ${schema}.decks (owner_id, category_id, study_date desc);

alter table ${schema}.decks enable row level security;
alter table ${schema}.categories enable row level security;
alter table ${schema}.cards enable row level security;
alter table ${schema}.card_progress enable row level security;
alter table ${schema}.results enable row level security;
alter table ${schema}.ai_usage enable row level security;

-- 간격 반복: 단계(0 새 카드, 1~5), 다음 복습일, 마지막 복습일
alter table ${schema}.card_progress add column if not exists box integer not null default 0;
alter table ${schema}.card_progress add column if not exists last_reviewed date;
alter table ${schema}.card_progress add column if not exists first_reviewed date;
alter table ${schema}.card_progress add column if not exists review_count integer not null default 0;
alter table ${schema}.card_progress add column if not exists due_date date;
-- 이미 기록이 있던 카드는 오늘 한 번 복습하게 (외운 카드는 2단계, 나머지는 1단계에서 시작)
update ${schema}.card_progress set
  box = case when known then 2 else 1 end,
  due_date = (now() at time zone 'Asia/Seoul')::date,
  first_reviewed = coalesce(first_reviewed, (updated_at at time zone 'Asia/Seoul')::date)
where due_date is null and box = 0;
create index if not exists card_progress_due_idx on ${schema}.card_progress (user_id, due_date);

-- 날짜별 학습 기록 (복습 수·정답 수, 연속 학습일 계산)
create table if not exists ${schema}.study_log (
  user_id  uuid not null,
  day      date not null,
  reviews  integer not null default 0,
  correct  integer not null default 0,
  primary key (user_id, day)
);
alter table ${schema}.study_log enable row level security;
`;
}
