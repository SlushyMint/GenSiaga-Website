-- Lock down public.leaderboard write access.
--
-- Before this migration, two policies granted the `public` role (i.e. anyone
-- holding the anon key, which every browser already has) unrestricted write
-- access to every row in this table:
--   - "Allow public insert/update" (INSERT, with_check = true)
--   - "Allow public update"        (UPDATE, qual = true, with_check = NULL,
--                                    which Postgres falls back to `qual` for)
-- Any visitor could insert arbitrary rows or overwrite any other player's
-- score with no authentication and no ownership check whatsoever.
--
-- This migration ties writes to real Supabase Auth accounts instead. Public
-- read access is left untouched — the leaderboard is meant to be visible to
-- everyone.

-- 1. Link each row to a real auth account.
--    Nullable: existing rows were written anonymously (free-text `name`, no
--    account behind them) and cannot be safely backfilled — a matching name
--    doesn't mean the same person. They become read-only under the policies
--    below rather than being deleted; decide separately whether to purge them.
alter table public.leaderboard
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- 2. One leaderboard row per authenticated user.
create unique index if not exists leaderboard_user_id_key
  on public.leaderboard (user_id)
  where user_id is not null;

-- 3. Drop the policies that allowed any visitor to write any row.
drop policy if exists "Allow public insert/update" on public.leaderboard;
drop policy if exists "Allow public update" on public.leaderboard;

-- 4. Replace with policies scoped to the authenticated user's own row.
create policy "Authenticated users can insert their own row"
  on public.leaderboard
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Authenticated users can update their own row"
  on public.leaderboard
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Rollback (manual, if ever needed):
--   drop policy "Authenticated users can insert their own row" on public.leaderboard;
--   drop policy "Authenticated users can update their own row" on public.leaderboard;
--   create policy "Allow public insert/update" on public.leaderboard for insert to public with check (true);
--   create policy "Allow public update" on public.leaderboard for update to public using (true);
--   -- (user_id column and its index are safe to leave in place either way)
