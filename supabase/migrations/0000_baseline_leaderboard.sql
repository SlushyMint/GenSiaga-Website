-- Historical baseline: public.leaderboard as it existed before version
-- control started tracking this project's schema, reconstructed from a live
-- schema + RLS inspection performed on 2026-07-14. Superseded by
-- 0001_lock_down_leaderboard_rls.sql.
--
-- Confirmed columns (information_schema.columns):
--   id          uuid                      not null  default gen_random_uuid()
--   name        text                      not null  (no default)
--   score       bigint                    not null  default 0
--   updated_at  timestamp with time zone  nullable  default now()
--
-- Confirmed original RLS policies (pg_policies), all targeting role `public`:
--   "Allow public read"          SELECT  qual=true
--   "Allow public insert/update" INSERT  with_check=true
--   "Allow public update"        UPDATE  qual=true, with_check=NULL
--
-- Do NOT run this against the live GenSiaga Supabase project — the table
-- already exists there with 0001 applied on top of it. This file exists so
-- the migration history can reconstruct a fresh environment from scratch,
-- and as a documented record of the original (insecure) state.

create table public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  score bigint not null default 0,
  updated_at timestamptz default now()
);

alter table public.leaderboard enable row level security;

create policy "Allow public read"
  on public.leaderboard
  for select
  to public
  using (true);

create policy "Allow public insert/update"
  on public.leaderboard
  for insert
  to public
  with check (true);

create policy "Allow public update"
  on public.leaderboard
  for update
  to public
  using (true);
