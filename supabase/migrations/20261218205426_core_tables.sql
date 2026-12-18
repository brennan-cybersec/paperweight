-- Step 3: the app's tables, named as in PLAN.md "Names to use".
-- Row level security is on for every table. Only signed-in users get access, and
-- per-person tables only show your own rows. Backend functions write api_calls and
-- price_snapshots with the service role, which bypasses row level security.

create extension if not exists pg_trgm with schema extensions;

-- ---------- cards: the card database, grows with every confirmed scan ----------
create table public.cards (
  id            uuid primary key default gen_random_uuid(),
  sport         text not null check (sport in ('basketball', 'football')),
  player        text not null,
  year          text not null,                  -- "2026-27" (basketball) or "2026" (football)
  set_name      text not null,                  -- "Topps", "Bowman Chrome", "Panini Select"
  card_number   text not null default '',       -- as printed: "139", "BCP-175"
  parallel      text not null default 'Base',   -- "Base", "Storm", "Gold Refractor"
  print_run     integer check (print_run > 0),  -- 50 for a card numbered /50
  is_rookie     boolean not null default false,
  art_path      text,                           -- my own cleaned-up photo, in storage (step 5)
  search_text   text generated always as (
                  lower(player || ' ' || year || ' ' || set_name || ' ' || card_number || ' ' || parallel)
                ) stored,
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);
create unique index cards_one_per_card on public.cards
  (sport, lower(player), year, lower(set_name), lower(card_number), lower(parallel));
create index cards_search on public.cards using gin (search_text extensions.gin_trgm_ops);

-- ---------- followed_players: players I shop ----------
create table public.followed_players (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  player      text not null,
  sport       text check (sport in ('basketball', 'football')),
  created_at  timestamptz not null default now()
);
create unique index followed_players_once on public.followed_players (user_id, lower(player));

-- ---------- binders: groups I make from my_cards ----------
create table public.binders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name        text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------- my_cards: cards I own ----------
create table public.my_cards (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade default auth.uid(),
  card_id          uuid not null references public.cards (id) on delete restrict,
  grade            text not null default 'Raw',   -- "Raw", "PSA 9"
  serial_number    text,                          -- "46/50"
  price_paid       numeric(10, 2),
  bought_on        date,
  photo_front_path text,
  photo_back_path  text,
  binder_id        uuid references public.binders (id) on delete set null,
  notes            text,
  created_at       timestamptz not null default now()
);
create index my_cards_user on public.my_cards (user_id);
create index my_cards_card on public.my_cards (card_id);

-- ---------- price_snapshots: weekly price per card and grade ----------
create table public.price_snapshots (
  id             uuid primary key default gen_random_uuid(),
  card_id        uuid not null references public.cards (id) on delete cascade,
  grade          text not null default 'Raw',
  week           date not null,                  -- Monday of the week
  median_asking  numeric(10, 2),                 -- labeled "asking" in the app
  listing_count  integer not null default 0,
  source         text not null default 'ebay_asking',
  fetched_at     timestamptz not null default now(),
  unique (card_id, grade, week, source)
);

-- ---------- scans: each scan, which model read it, and the result ----------
create table public.scans (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade default auth.uid(),
  card_id          uuid references public.cards (id) on delete set null,  -- set once I confirm
  model            text not null,                -- claude-haiku-5-5, or claude-opus-5-5
  confidence       text check (confidence in ('sure', 'unsure', 'highly_unsure')),
  result           jsonb not null,               -- what the model read
  photo_front_path text,
  photo_back_path  text,
  confirmed        boolean not null default false,
  created_at       timestamptz not null default now()
);
create index scans_user on public.scans (user_id, created_at desc);

-- ---------- api_calls: every paid API call, with tokens and cost ----------
create table public.api_calls (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references auth.users (id) on delete set null,
  scan_id        uuid references public.scans (id) on delete set null,
  service        text not null,                  -- 'claude', 'ebay'
  model          text,
  endpoint       text not null,
  status         integer,
  ms             integer,
  input_tokens   integer,
  output_tokens  integer,
  cost_usd       numeric(10, 6) not null default 0,
  live           boolean not null default true,  -- false when dev mode replayed a saved answer
  error          text,
  created_at     timestamptz not null default now()
);
create index api_calls_month on public.api_calls (created_at);

-- ---------- row level security ----------
alter table public.cards            enable row level security;
alter table public.followed_players enable row level security;
alter table public.binders          enable row level security;
alter table public.my_cards         enable row level security;
alter table public.price_snapshots  enable row level security;
alter table public.scans            enable row level security;
alter table public.api_calls        enable row level security;

-- cards: anyone signed in can search and add; only the person who added a card can change it
create policy "cards: read when signed in"   on public.cards for select to authenticated using (true);
create policy "cards: add when signed in"    on public.cards for insert to authenticated with check (created_by = (select auth.uid()));
create policy "cards: change my own"         on public.cards for update to authenticated using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

-- per-person tables: only my own rows
create policy "followed_players: mine" on public.followed_players for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "binders: mine" on public.binders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "my_cards: mine" on public.my_cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "scans: mine" on public.scans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- written only by backend functions; readable in the app
create policy "price_snapshots: read when signed in" on public.price_snapshots for select to authenticated using (true);
create policy "api_calls: read mine" on public.api_calls for select to authenticated using (user_id = (select auth.uid()));

-- table access for signed-in users (row level security still decides which rows)
revoke all on public.cards, public.followed_players, public.binders, public.my_cards,
  public.price_snapshots, public.scans, public.api_calls from anon;
grant select, insert, update on public.cards to authenticated;
grant select, insert, update, delete on public.followed_players, public.binders, public.my_cards, public.scans to authenticated;
grant select on public.price_snapshots, public.api_calls to authenticated;
