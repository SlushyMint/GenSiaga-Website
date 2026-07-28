-- Educator dashboard: profiles (role), cohorts, cohort membership via
-- join-code, and two SECURITY DEFINER RPCs. See project plan for full
-- rationale; key point repeated here since it's security-critical:
--
-- auth.users.raw_user_meta_data is CLIENT-WRITABLE by the signed-in user
-- (supabase.auth.updateUser({ data: {...} })), so it must never be trusted
-- as an authorization source. Role is captured ONCE at signup by a trigger
-- into public.profiles, which has no INSERT/UPDATE policy for authenticated
-- users — that absence is the actual security boundary preventing a student
-- from self-promoting to educator after the fact.

-- ============================================================
-- profiles: one row per auth user, role fixed at creation time.
-- ============================================================
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student', 'educator')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Deliberately no insert/update/delete policy for authenticated/anon —
-- profiles are only ever written by the trigger below (SECURITY DEFINER,
-- bypasses RLS) or manually by the project owner via the SQL editor.

-- Auto-create a profile row whenever a new auth user is created, reading
-- role from the metadata passed into signUp()'s options.data. This is
-- Supabase's documented pattern for syncing auth.users -> public tables,
-- and sidesteps the RLS timing problem where a freshly-signed-up user (with
-- email confirmation pending) has no active session yet to satisfy an
-- auth.uid()-scoped insert policy.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name, role)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    case
      when new.raw_user_meta_data->>'role' = 'educator' then 'educator'
      else 'student'
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill accounts created before this migration existed. They never
-- passed a role at signup, so they default to 'student' — correct, since
-- none of them opted into educator during a signup flow that didn't yet
-- offer the choice.
insert into public.profiles (user_id, full_name, role)
select id, raw_user_meta_data->>'full_name', 'student'
from auth.users
where id not in (select user_id from public.profiles);

-- ============================================================
-- cohorts: owned by an educator, joined via a short human-typeable code.
-- ============================================================
create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create index cohorts_educator_id_idx on public.cohorts (educator_id, created_at desc);

alter table public.cohorts enable row level security;

create policy "Educators can read their own cohorts"
  on public.cohorts
  for select
  to authenticated
  using (auth.uid() = educator_id);

create policy "Educators can create their own cohorts"
  on public.cohorts
  for insert
  to authenticated
  with check (auth.uid() = educator_id);

-- Deliberately no student-facing select policy: students never read the
-- cohorts table directly (that would let them enumerate other cohorts and
-- educator ids). Joining happens only through redeem_cohort_join_code()
-- below, which looks up a single row by exact code match.

-- ============================================================
-- cohort_memberships: which students belong to which cohort.
-- ============================================================
create table public.cohort_memberships (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (cohort_id, student_id)
);

create index cohort_memberships_student_id_idx on public.cohort_memberships (student_id);
create index cohort_memberships_cohort_id_idx on public.cohort_memberships (cohort_id);

alter table public.cohort_memberships enable row level security;

create policy "Students can read their own memberships"
  on public.cohort_memberships
  for select
  to authenticated
  using (auth.uid() = student_id);

create policy "Educators can read memberships of their own cohorts"
  on public.cohort_memberships
  for select
  to authenticated
  using (
    exists (
      select 1 from public.cohorts
      where cohorts.id = cohort_memberships.cohort_id
      and cohorts.educator_id = auth.uid()
    )
  );

-- Deliberately no insert policy: membership rows are only created via
-- redeem_cohort_join_code() (SECURITY DEFINER), never a direct client insert
-- — a student can't fabricate a cohort_id they discovered some other way.

-- ============================================================
-- redeem_cohort_join_code: student-facing RPC, the only way a
-- cohort_memberships row gets created.
-- ============================================================
create function public.redeem_cohort_join_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cohort record;
  v_already_member boolean;
begin
  if auth.uid() is null then
    raise exception 'Harus masuk terlebih dahulu.';
  end if;

  select id, name into v_cohort
  from public.cohorts
  where join_code = upper(trim(p_code));

  if v_cohort.id is null then
    raise exception 'Kode cohort tidak ditemukan.';
  end if;

  select exists (
    select 1 from public.cohort_memberships
    where cohort_id = v_cohort.id and student_id = auth.uid()
  ) into v_already_member;

  if not v_already_member then
    insert into public.cohort_memberships (cohort_id, student_id)
    values (v_cohort.id, auth.uid())
    on conflict (cohort_id, student_id) do nothing;
  end if;

  return jsonb_build_object('cohort_name', v_cohort.name, 'already_member', v_already_member);
end;
$$;

-- ============================================================
-- get_cohort_analytics: educator-facing RPC, aggregate-only by
-- construction — no per-student row ever leaves this function. The
-- ownership check below is the real access-control boundary since this
-- function bypasses RLS (SECURITY DEFINER) to read other users'
-- competency_snapshots/attempts.
-- ============================================================
create function public.get_cohort_analytics(p_cohort_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_owner boolean;
  v_student_count integer;
  v_dimensions jsonb;
  v_scenarios jsonb;
begin
  select exists (
    select 1 from public.cohorts
    where id = p_cohort_id and educator_id = auth.uid()
  ) into v_is_owner;

  if not v_is_owner then
    raise exception 'Tidak diizinkan mengakses analitik cohort ini.';
  end if;

  select count(*) into v_student_count
  from public.cohort_memberships
  where cohort_id = p_cohort_id;

  -- Latest competency snapshot per student in this cohort, then averaged
  -- per dimension excluding nulls — "n" travels with each average so the
  -- UI never implies a dimension was measured when it wasn't (same
  -- never-fabricate-a-score principle as mergeCompetencySnapshot).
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
  select jsonb_build_object(
    'threat_recognition', jsonb_build_object('avg', round(avg(threat_recognition)), 'n', count(threat_recognition)),
    'decision_accuracy', jsonb_build_object('avg', round(avg(decision_accuracy)), 'n', count(decision_accuracy)),
    'response_readiness', jsonb_build_object('avg', round(avg(response_readiness)), 'n', count(response_readiness)),
    'privacy_awareness', jsonb_build_object('avg', round(avg(privacy_awareness)), 'n', count(privacy_awareness)),
    'security_habits', jsonb_build_object('avg', round(avg(security_habits)), 'n', count(security_habits)),
    'cyber_resilience_score', jsonb_build_object('avg', round(avg(cyber_resilience_score)), 'n', count(cyber_resilience_score))
  ) into v_dimensions
  from latest_snapshot;

  -- Per-scenario completion rate: distinct cohort members with >=1 attempt
  -- on that scenario, divided by cohort size.
  select coalesce(jsonb_agg(row), '[]'::jsonb) into v_scenarios
  from (
    select jsonb_build_object(
      'slug', s.slug,
      'title', s.title,
      'completed_count', count(distinct a.user_id)
    ) as row
    from public.scenarios s
    left join public.attempts a
      on a.scenario_id = s.id
      and a.user_id in (select student_id from public.cohort_memberships where cohort_id = p_cohort_id)
    where s.status = 'published'
    group by s.id, s.slug, s.title
    order by s.slug
  ) t;

  return jsonb_build_object(
    'student_count', v_student_count,
    'dimensions', coalesce(v_dimensions, '{}'::jsonb),
    'scenarios', v_scenarios
  );
end;
$$;
