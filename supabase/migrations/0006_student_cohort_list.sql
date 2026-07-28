-- Students' persistent "my cohorts" list. Previously the only feedback a
-- student got after joining was an ephemeral confirmation message on
-- /join-cohort, lost on refresh/navigation — no durable place to see which
-- cohort(s) they'd joined.

-- ============================================================
-- cohorts: let a student read the cohorts they are already a member of.
-- Scoped through cohort_memberships so this does NOT let a student
-- enumerate cohorts they haven't joined (unlike a blanket select policy) —
-- the row must already have a matching cohort_memberships entry proving
-- membership before it becomes visible.
-- ============================================================
create policy "Students can read cohorts they belong to"
  on public.cohorts
  for select
  to authenticated
  using (
    exists (
      select 1 from public.cohort_memberships
      where cohort_memberships.cohort_id = cohorts.id
      and cohort_memberships.student_id = auth.uid()
    )
  );
