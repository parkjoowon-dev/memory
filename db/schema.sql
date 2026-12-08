-- 앱이 처음 DB에 접속할 때 자동으로 실행하는 것과 같다 (src/lib/schema.ts). 직접 돌릴 때 스키마 이름을 맞춘다.

create schema if not exists memory_schema;

create table if not exists memory_schema.decks (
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
create index if not exists decks_owner_idx on memory_schema.decks (owner_id, updated_at desc);
create index if not exists decks_public_idx on memory_schema.decks (is_public, updated_at desc);

create table if not exists memory_schema.cards (
  id          uuid primary key default gen_random_uuid(),
  deck_id     uuid not null references memory_schema.decks(id) on delete cascade,
  front       text not null,
  back        text not null,
  note        text not null default '',
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists cards_deck_idx on memory_schema.cards (deck_id, position);

create table if not exists memory_schema.card_progress (
  user_id        uuid not null,
  card_id        uuid not null references memory_schema.cards(id) on delete cascade,
  deck_id        uuid not null references memory_schema.decks(id) on delete cascade,
  known          boolean not null default false,
  correct_count  integer not null default 0,
  wrong_count    integer not null default 0,
  last_correct   boolean,
  updated_at     timestamptz not null default now(),
  primary key (user_id, card_id)
);
create index if not exists card_progress_deck_idx on memory_schema.card_progress (user_id, deck_id);

create table if not exists memory_schema.results (
  id          bigserial primary key,
  user_id     uuid not null,
  deck_id     uuid not null references memory_schema.decks(id) on delete cascade,
  kind        text not null check (kind in ('exam', 'game')),
  score       integer not null,
  total       integer not null default 0,
  correct     integer not null default 0,
  seconds     integer not null default 0,
  moves       integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists results_user_deck_idx on memory_schema.results (user_id, deck_id, kind, created_at desc);

create table if not exists memory_schema.ai_usage (
  user_id  uuid not null,
  day      date not null,
  count    integer not null default 0,
  primary key (user_id, day)
);

alter table memory_schema.decks enable row level security;
alter table memory_schema.cards enable row level security;
alter table memory_schema.card_progress enable row level security;
alter table memory_schema.results enable row level security;
alter table memory_schema.ai_usage enable row level security;
