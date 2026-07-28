-- Fixes 42P17 "infinite recursion detected in policy for relation cohorts"
-- introduced by migration 0006. The new "Students can read cohorts they
-- belong to" policy queried cohort_memberships directly, but
-- cohort_memberships already has its own SELECT policies (from 0004/0005)
-- that query cohorts back — a circular RLS reference between the two
-- tables. Breaking the cycle with a SECURITY DEFINER helper (same pattern
-- as get_cohort_analytics/get_cohort_roster elsewhere in this schema):
-- the function's internal query runs as the table owner, which bypasses
-- RLS entirely, so it never re-triggers cohort_memberships' policies.

drop policy "Students can read cohorts they belong to" on public.cohorts;

create function public.is_cohort_member(p_cohort_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.cohort_memberships
    where cohort_id = p_cohort_id and student_id = auth.uid()
  );
$$;

create policy "Students can read cohorts they belong to"
  on public.cohorts
  for select
  to authenticated
  using (public.is_cohort_member(id));
