-- Educator cohort management: rename/delete a cohort, regenerate its join
-- code, remove a student, and a name/email-only roster RPC (analytics stays
-- aggregate-only elsewhere; this is the one place individual identity is
-- exposed, scoped to the owning educator only).

-- ============================================================
-- cohorts: allow the owning educator to update/delete their own cohort.
-- ============================================================
create policy "Educators can update their own cohorts"
  on public.cohorts
  for update
  to authenticated
  using (auth.uid() = educator_id)
  with check (auth.uid() = educator_id);

create policy "Educators can delete their own cohorts"
  on public.cohorts
  for delete
  to authenticated
  using (auth.uid() = educator_id);

-- ============================================================
-- cohort_memberships: allow the owning educator to remove a student.
-- Mirrors the existing "Educators can read memberships of their own
-- cohorts" select policy from 0004.
-- ============================================================
create policy "Educators can remove memberships from their own cohorts"
  on public.cohort_memberships
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.cohorts
      where cohorts.id = cohort_memberships.cohort_id
      and cohorts.educator_id = auth.uid()
    )
  );

-- ============================================================
-- get_cohort_roster: educator-facing RPC, name/email only — no scores.
-- Ownership check mirrors get_cohort_analytics; this is the only path that
-- exposes a student's name/email to their educator (no direct client-side
-- select on profiles/auth.users for other users is ever granted).
-- ============================================================
create function public.get_cohort_roster(p_cohort_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_owner boolean;
  v_roster jsonb;
begin
  select exists (
    select 1 from public.cohorts
    where id = p_cohort_id and educator_id = auth.uid()
  ) into v_is_owner;

  if not v_is_owner then
    raise exception 'Tidak diizinkan mengakses anggota cohort ini.';
  end if;

  select coalesce(jsonb_agg(row order by row->>'full_name'), '[]'::jsonb) into v_roster
  from (
    select jsonb_build_object(
      'student_id', cm.student_id,
      'full_name', p.full_name,
      'email', u.email
    ) as row
    from public.cohort_memberships cm
    join public.profiles p on p.user_id = cm.student_id
    join auth.users u on u.id = cm.student_id
    where cm.cohort_id = p_cohort_id
  ) t;

  return v_roster;
end;
$$;
