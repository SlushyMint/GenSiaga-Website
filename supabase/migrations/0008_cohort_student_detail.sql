-- Per-student drill-down for educators (full breakdown, per explicit user
-- decision: all 5 competency dimensions + cyber resilience score + per-quest
-- completion, per student — no extra safeguard beyond the existing
-- owner-only RLS boundary already protecting the name/email roster).
--
-- Supersedes get_cohort_roster (0005) rather than adding alongside it — the
-- roster's job (name/email per student) is a strict subset of this richer
-- query, so there is no reason to run two overlapping queries.

drop function public.get_cohort_roster(uuid);

create function public.get_cohort_student_detail(p_cohort_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_owner boolean;
  v_result jsonb;
begin
  select exists (
    select 1 from public.cohorts
    where id = p_cohort_id and educator_id = auth.uid()
  ) into v_is_owner;

  if not v_is_owner then
    raise exception 'Tidak diizinkan mengakses detail siswa cohort ini.';
  end if;

  with latest_snapshot as (
    select distinct on (cs.user_id)
      cs.user_id, cs.threat_recognition, cs.decision_accuracy,
      cs.response_readiness, cs.privacy_awareness, cs.security_habits,
      cs.cyber_resilience_score
    from public.competency_snapshots cs
    join public.cohort_memberships cm
      on cm.student_id = cs.user_id and cm.cohort_id = p_cohort_id
    order by cs.user_id, cs.created_at desc
  )
  select coalesce(jsonb_agg(row order by row->>'full_name'), '[]'::jsonb) into v_result
  from (
    select jsonb_build_object(
      'student_id', cm.student_id,
      'full_name', p.full_name,
      'email', u.email,
      'dimensions', jsonb_build_object(
        'threat_recognition', ls.threat_recognition,
        'decision_accuracy', ls.decision_accuracy,
        'response_readiness', ls.response_readiness,
        'privacy_awareness', ls.privacy_awareness,
        'security_habits', ls.security_habits,
        'cyber_resilience_score', ls.cyber_resilience_score
      ),
      'scenarios', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'slug', s.slug,
          'title', s.title,
          'completed', exists (
            select 1 from public.attempts a
            where a.scenario_id = s.id and a.user_id = cm.student_id
          )
        ) order by s.slug), '[]'::jsonb)
        from public.scenarios s
        where s.status = 'published'
      )
    ) as row
    from public.cohort_memberships cm
    join public.profiles p on p.user_id = cm.student_id
    join auth.users u on u.id = cm.student_id
    left join latest_snapshot ls on ls.user_id = cm.student_id
    where cm.cohort_id = p_cohort_id
  ) t;

  return v_result;
end;
$$;
