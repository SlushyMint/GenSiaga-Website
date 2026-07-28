-- Core learning-loop schema: versioned scenarios, attempts, and competency
-- history. This is the first slice of the target data model from the audit
-- (full model: User, Scenario, Attempt, Competency, Recommendation, etc.) —
-- only what the Phishing Net vertical slice actually needs. Other entities
-- (Institution, Cohort, Assignment, Badge, ...) are deliberately deferred
-- until a second scenario type proves out what's actually shared.

-- ============================================================
-- scenarios: versioned, data-driven scenario content.
-- ============================================================
create table public.scenarios (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  version integer not null default 1,
  title text not null,
  description text not null,
  category text not null,
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  target_competencies text[] not null default '{}',
  -- Structured scenario content (warning signs, distractors, scoring points,
  -- explanations, timer, etc). Shape is scenario-type-specific and documented
  -- per-scenario in the seed data below rather than forced into a rigid
  -- shared schema this early — see brief section 7 for the target fields.
  content jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  author text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, version)
);

alter table public.scenarios enable row level security;

-- Published scenarios are readable by anyone, including guests — the app
-- allows guest play; only leaderboard/competency writes require an account.
create policy "Published scenarios are publicly readable"
  on public.scenarios
  for select
  to public
  using (status = 'published');

-- No insert/update/delete policy for anon/authenticated: scenario content is
-- curated via migrations/admin tooling for now, not user-writable.

-- ============================================================
-- attempts: one row per scenario playthrough.
-- ============================================================
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario_id uuid not null references public.scenarios(id),
  scenario_version integer not null,
  attempt_number integer not null default 1,
  -- Idempotency key: the client generates one token per playthrough and
  -- resubmits the same token on retry (e.g. double-click, network retry).
  -- A unique constraint means a second submission with the same token is a
  -- safe no-op instead of double-awarding XP/competency updates.
  client_token uuid not null unique,
  selected_indicators text[] not null default '{}',
  missed_indicators text[] not null default '{}',
  incorrect_indicators text[] not null default '{}',
  selected_action text,
  response_time_ms integer,
  hints_used integer not null default 0,
  confidence_level smallint check (confidence_level between 1 and 5),
  score_breakdown jsonb not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);

create index attempts_user_id_idx on public.attempts (user_id, completed_at desc);
create index attempts_scenario_id_idx on public.attempts (scenario_id);

alter table public.attempts enable row level security;

create policy "Users can read their own attempts"
  on public.attempts
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own attempts"
  on public.attempts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- No update/delete policy: attempts are an immutable history once recorded.

-- ============================================================
-- competency_snapshots: append-only history of the 5-dimension model.
-- ============================================================
create table public.competency_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null references public.attempts(id),
  -- Each dimension is nullable: null means "not yet assessed by any
  -- completed scenario", not "scored zero". A single scenario only ever
  -- updates the dimensions it actually targets (see scenarios.target_competencies).
  threat_recognition numeric,
  decision_accuracy numeric,
  response_readiness numeric,
  privacy_awareness numeric,
  security_habits numeric,
  -- Cyber Resilience Score is only computed once all 5 dimensions have at
  -- least one real measurement; null until then. Never store this without
  -- the component scores above (brief: "never store only the overall score").
  cyber_resilience_score numeric,
  weights_version text not null default 'v1',
  created_at timestamptz not null default now()
);

create index competency_snapshots_user_id_idx on public.competency_snapshots (user_id, created_at desc);

alter table public.competency_snapshots enable row level security;

create policy "Users can read their own competency history"
  on public.competency_snapshots
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own competency snapshots"
  on public.competency_snapshots
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- No update/delete policy: snapshots are an immutable history, never edited.

-- ============================================================
-- recommendations: rule-based "what to do next", with evidence.
-- ============================================================
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  competency_gap text not null,
  evidence jsonb not null,
  recommended_scenario_id uuid references public.scenarios(id),
  recommended_difficulty text,
  explanation text not null,
  confidence numeric,
  engine_version text not null default 'rules-v1',
  created_at timestamptz not null default now()
);

create index recommendations_user_id_idx on public.recommendations (user_id, created_at desc);

alter table public.recommendations enable row level security;

create policy "Users can read their own recommendations"
  on public.recommendations
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own recommendations"
  on public.recommendations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- ============================================================
-- Seed: Phishing Net v1, migrated from the hardcoded RED_FLAGS/EMAILS
-- arrays in src/components/PhishingGame.tsx. Only the scoring-relevant data
-- moves here; the Gmail-clone layout/chrome stays as component presentation.
-- This scenario only tests threat_recognition (spotting the 5 warning
-- signs) and decision_accuracy (not clicking the fake CTA trap) — it does
-- NOT exercise response_readiness, privacy_awareness, or security_habits,
-- so those are intentionally left out of target_competencies.
-- ============================================================
insert into public.scenarios (slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'phishing-net',
  1,
  'Phishing Net',
  'Identifikasi tanda-tanda email penipuan sebelum kamu jadi korban. Temukan semua red flags yang tersembunyi!',
  'phishing',
  'beginner',
  array['threat_recognition', 'decision_accuracy'],
  'published',
  'GenSiaga (migrated from V1 hardcoded content)',
  '{
    "timeLimitSeconds": 60,
    "warningSigns": [
      {
        "id": "domain",
        "label": "support@bankk-bca.com",
        "explanation": "Domain pengirim ''bankk-bca.com'' adalah PALSU! Domain resmi BCA adalah ''bca.co.id''. Typosquatting seperti ini (''bankk'') sering digunakan penipu agar terlihat meyakinkan.",
        "points": 150
      },
      {
        "id": "urgency",
        "label": "SEGERA verifikasi atau akun Anda akan DIBLOKIR dalam 24 jam!",
        "explanation": "Tekanan waktu dan ancaman pemblokiran adalah taktik klasik social engineering. Bank asli TIDAK akan mengancam memblokir akun via email dengan batas waktu singkat.",
        "points": 120
      },
      {
        "id": "link",
        "label": "https://bit.ly/verif-bca-secure",
        "explanation": "Bank resmi TIDAK PERNAH menggunakan URL shortener (bit.ly, tinyurl, dll). Link ini bisa mengarah ke situs phishing yang mencuri data loginmu.",
        "points": 150
      },
      {
        "id": "greeting",
        "label": "Dear Valued Customer",
        "explanation": "Bank sungguhan yang memiliki datamu akan SELALU menyebut namamu. Sapaan generik ''Valued Customer'' menandakan email massal dari penipu.",
        "points": 100
      },
      {
        "id": "grammar",
        "label": "Mohon melakukan verifikasikan data anda secepatnya",
        "explanation": "Perhatikan kata ''verifikasikan'' — ini bukan bahasa Indonesia baku. Email resmi bank selalu melalui proofreading ketat. Typo = red flag!",
        "points": 80
      }
    ],
    "trapAction": {
      "id": "fake_cta_click",
      "description": "Mengklik tombol ''Verifikasi Identitas Sekarang'' sebelum menandai link tersebut sebagai red flag",
      "failsScenario": true
    },
    "inbox": [
      { "id": "phishing", "from": "Tim Keamanan BCA", "email": "support@bankk-bca.com", "subject": "[PENTING] Akun BCA Anda Memerlukan Verifikasi Segera", "suspicious": true },
      { "id": "legit1", "from": "Tokopedia", "email": "no-reply@tokopedia.com", "subject": "Pesananmu sudah dikirim!", "suspicious": false },
      { "id": "legit2", "from": "Atasan Kantor", "email": "manager@perusahaan.co.id", "subject": "Re: Jadwal Meeting Q2", "suspicious": false },
      { "id": "legit3", "from": "LinkedIn", "email": "notifications@linkedin.com", "subject": "5 orang melihat profilmu minggu ini", "suspicious": false }
    ]
  }'::jsonb
);
