-- Tracks whether a recommendation's explanation text came from the
-- deterministic rule engine or was rewritten by the (optional, local-dev
-- only) AI enrichment layer — same transparency convention already used
-- elsewhere in this project (guest leaderboard banner, "hasil belum
-- tersimpan" notices): never let a fallback silently masquerade as the
-- primary path.
alter table public.recommendations
  add column explanation_source text not null default 'rules'
  check (explanation_source in ('rules', 'ai'));
