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

alter table ${schema}.decks enable row level security;
alter table ${schema}.cards enable row level security;
alter table ${schema}.card_progress enable row level security;
alter table ${schema}.results enable row level security;
alter table ${schema}.ai_usage enable row level security;
`;
}
