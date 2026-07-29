-- Adds scenario variants and difficulty tiers on top of the existing
-- versioned `scenarios` table, and fixes the fact that nothing has ever
-- targeted privacy_awareness (which left cyber_resilience_score permanently
-- null and the recommendation engine's "not yet assessed" branch a dead
-- end — see mergeCompetencySnapshot in src/lib/scoring/competency.ts and
-- computeRecommendation in src/lib/recommendations/rules.ts).
--
-- `game_key` is the new stable per-game handle; `slug` stays the unique
-- identity of one scenario row. A game can now have several interchangeable
-- scenarios (same difficulty, different content — real replay variation)
-- and/or several difficulty tiers, all sharing one `game_key`. The app
-- resolves which row to play client-side (src/lib/scenarios/resolve.ts)
-- and the server re-validates by id + game_key on submit
-- (fetchPublishedScenarioById in src/lib/attempts/actions.ts) — content
-- itself is still never trusted from the client.

-- ============================================================
-- game_key: backfill from the existing slug (identical values for every
-- row that exists today), then require it going forward.
-- ============================================================
alter table public.scenarios add column if not exists game_key text;
update public.scenarios set game_key = slug where game_key is null;
alter table public.scenarios alter column game_key set not null;

create index if not exists scenarios_game_key_difficulty_idx on public.scenarios (game_key, difficulty, status);

-- ============================================================
-- Re-label the 3 rows that were mislabelled 'intermediate' relative to the
-- recommendation engine, which overwhelmingly recommends 'beginner' — all
-- 4 original scenarios are intro-level content. phishing-net was already
-- 'beginner'; included here too for a single idempotent statement.
-- ============================================================
update public.scenarios set difficulty = 'beginner'
where slug in ('phishing-net', 'password-mix', '2fa-quest', 'soceng-chat');

-- ============================================================
-- phishing-net v1: add the `narrative` block the component now renders
-- from (sender identity, subject, body copy, CTA, signature) instead of
-- hardcoding it in JSX — a prerequisite for any variant to actually read
-- differently. This is an additive jsonb merge; every existing field
-- (warningSigns, trapAction, inbox, timeLimitSeconds) is untouched, and the
-- copy below reproduces the previous hardcoded text exactly so scoring and
-- the on-screen email are unchanged for this row.
-- ============================================================
update public.scenarios
set content = content || '{
  "narrative": {
    "senderName": "Tim Keamanan BCA",
    "senderInitial": "B",
    "subject": "[PENTING] Akun BCA Anda Memerlukan Verifikasi Segera",
    "dateLabel": "13 Apr 2025, 09:42",
    "bodyIntroLines": [
      "Kami dari Tim Keamanan Bank Central Asia (BCA) ingin menginformasikan bahwa sistem kami telah mendeteksi aktivitas login yang tidak biasa pada akun Anda dari perangkat yang tidak dikenal.",
      "Untuk melindungi keamanan akun Anda, kami perlu melakukan verifikasi identitas pemilik akun."
    ],
    "afterGrammarText": "untuk menghindari pemblokiran akun BCA Mobile dan m-BCA Anda.",
    "ctaText": "Verifikasi Identitas Sekarang",
    "disclaimerText": "Jika Anda tidak melakukan verifikasi dalam waktu yang ditentukan, akun Anda akan ditangguhkan secara otomatis demi keamanan.",
    "signatureLines": [
      "PT Bank Central Asia Tbk - Menara BCA, Grand Indonesia",
      "Jl. M.H. Thamrin No.1, Jakarta 10310",
      "(c) 2025 Bank Central Asia. All rights reserved."
    ]
  }
}'::jsonb
where slug = 'phishing-net' and version = 1;

-- ============================================================
-- phishing-net beginner variant: a second, unrelated persona (fake
-- ShopeePay cashback claim) so replaying the game at the same tier doesn't
-- always show the same email. Same 5 flag ids/points as v1 so leaderboard
-- comparisons across a random draw stay fair within this tier.
-- ============================================================
insert into public.scenarios (game_key, slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'phishing-net',
  'phishing-net-ewallet',
  1,
  'Phishing Net',
  'Varian: klaim saldo e-wallet palsu mengatasnamakan ShopeePay.',
  'phishing',
  'beginner',
  array['threat_recognition', 'decision_accuracy'],
  'published',
  'GenSiaga (variant content)',
  '{
    "timeLimitSeconds": 60,
    "narrative": {
      "senderName": "Customer Care ShopeePay",
      "senderInitial": "S",
      "subject": "Saldo ShopeePay Anda Akan Hangus - Klaim Sekarang",
      "dateLabel": "2 Jun 2025, 14:07",
      "bodyIntroLines": [
        "Kami dari Tim ShopeePay ingin menginformasikan bahwa Anda memiliki saldo cashback yang belum diklaim dari promo ulang tahun aplikasi.",
        "Klaim dapat dilakukan langsung melalui tautan verifikasi di bawah ini."
      ],
      "afterGrammarText": "agar saldo cashback anda tidak hangus otomatis oleh sistem.",
      "ctaText": "Klaim Saldo Sekarang",
      "disclaimerText": "Apabila klaim tidak dilakukan dalam waktu yang ditentukan, saldo akan dianggap hangus dan tidak dapat dipulihkan kembali.",
      "signatureLines": [
        "PT Shopee International Indonesia - Menara Bosowa, Jakarta Selatan",
        "Jl. Jend. Sudirman Kav. 25, Jakarta 12920",
        "(c) 2025 ShopeePay. All rights reserved."
      ]
    },
    "warningSigns": [
      { "id": "domain", "label": "care@shopee-id.support", "explanation": "Domain pengirim shopee-id.support BUKAN domain resmi Shopee/ShopeePay (shopee.co.id). Domain tambahan seperti .support sering dipakai penipu agar terlihat resmi padahal bukan.", "points": 150 },
      { "id": "urgency", "label": "Saldo ShopeePay Anda akan HANGUS dalam 3 jam jika tidak diklaim!", "explanation": "Tekanan waktu ekstrem (hitungan jam) adalah taktik klasik agar korban tidak sempat berpikir jernih. Promo resmi tidak pernah punya deadline sesempit ini dikirim mendadak lewat email.", "points": 120 },
      { "id": "link", "label": "http://tinyurl.com/klaim-shopeepay", "explanation": "Aplikasi resmi seperti ShopeePay TIDAK PERNAH memakai URL shortener (tinyurl, bit.ly) untuk klaim saldo. Ini bisa mengarah ke situs phishing pencuri data login.", "points": 150 },
      { "id": "greeting", "label": "Yth. Pelanggan Setia", "explanation": "Aplikasi yang memiliki data lengkapmu akan selalu menyapa dengan nama akun terdaftar. Sapaan generik seperti ini menandakan email massal yang dikirim ke ribuan target sekaligus.", "points": 100 },
      { "id": "grammar", "label": "Mohon diklaim secepat nya sebelum kadaluarsa", "explanation": "Perhatikan kesalahan penulisan pada kata secepat nya yang seharusnya digabung menjadi satu kata. Komunikasi resmi dari platform besar selalu melalui proofreading ketat sebelum dikirim ke pengguna.", "points": 80 }
    ],
    "trapAction": {
      "id": "fake_cta_click",
      "description": "Mengklik tombol Klaim Saldo Sekarang sebelum menandai link tersebut sebagai red flag",
      "failsScenario": true
    },
    "inbox": [
      { "id": "phishing", "from": "Customer Care ShopeePay", "email": "care@shopee-id.support", "subject": "Saldo ShopeePay Anda Akan Hangus - Klaim Sekarang", "suspicious": true }
    ]
  }'::jsonb
)
on conflict (slug, version) do nothing;

-- ============================================================
-- phishing-net intermediate variant: adds a 6th sign tagged
-- privacy_awareness (a request to reply with card number + OTP) so this is
-- the first scenario that ever measures that dimension — this is what
-- unblocks cyber_resilience_score (previously always null, since it
-- requires all 5 dimensions to have at least one real measurement) and
-- gives the recommendation engine's "not yet assessed: privacy_awareness"
-- branch somewhere to actually point a learner.
-- ============================================================
insert into public.scenarios (game_key, slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'phishing-net',
  'phishing-net-databank',
  1,
  'Phishing Net',
  'Varian menengah: permintaan data kartu dan OTP mengatasnamakan Bank Mandiri.',
  'phishing',
  'intermediate',
  array['threat_recognition', 'decision_accuracy', 'privacy_awareness'],
  'published',
  'GenSiaga (variant content)',
  '{
    "timeLimitSeconds": 60,
    "narrative": {
      "senderName": "Layanan Nasabah Mandiri",
      "senderInitial": "M",
      "subject": "Konfirmasi Data Wajib - Rekening Anda Terindikasi Bermasalah",
      "dateLabel": "9 Sep 2025, 08:15",
      "bodyIntroLines": [
        "Kami dari Layanan Nasabah Bank Mandiri menginformasikan bahwa sistem mendeteksi transaksi mencurigakan pada rekening Anda dari lokasi yang tidak biasa.",
        "Demi keamanan dana Anda, kami memerlukan konfirmasi data secara langsung melalui email ini."
      ],
      "afterGrammarText": "supaya rekening anda tidak terkena pemblokiran sementara oleh sistem keamanan.",
      "ctaText": "Konfirmasi Data Sekarang",
      "disclaimerText": "Apabila konfirmasi tidak diterima dalam waktu yang ditentukan, seluruh akses rekening akan dibekukan sampai verifikasi manual di kantor cabang.",
      "signatureLines": [
        "PT Bank Mandiri (Persero) Tbk - Plaza Mandiri, Jakarta Selatan",
        "Jl. Jend. Gatot Subroto Kav. 36-38, Jakarta 12190",
        "(c) 2025 Bank Mandiri. All rights reserved."
      ]
    },
    "warningSigns": [
      { "id": "domain", "label": "cs@mandiri-verifikasi.net", "explanation": "Domain pengirim mandiri-verifikasi.net BUKAN domain resmi Bank Mandiri (bankmandiri.co.id). Menambahkan kata seperti verifikasi pada domain palsu adalah trik umum agar terlihat meyakinkan.", "points": 150, "competency": "threat_recognition" },
      { "id": "urgency", "label": "Rekening Anda akan DIBEKUKAN dalam 2 jam jika tidak dikonfirmasi!", "explanation": "Ancaman pembekuan rekening dengan batas waktu sesingkat ini adalah tekanan psikologis klasik. Bank resmi selalu memberi waktu wajar dan jalur resmi untuk verifikasi, bukan ancaman via email.", "points": 120, "competency": "threat_recognition" },
      { "id": "link", "label": "http://bit.ly/konfirmasi-mandiri-aman", "explanation": "Bank resmi tidak pernah memakai URL shortener untuk link konfirmasi data nasabah. Link seperti ini sering mengarah ke halaman phishing yang meniru tampilan situs bank asli.", "points": 150, "competency": "threat_recognition" },
      { "id": "greeting", "label": "Kepada Nasabah Yang Terhormat", "explanation": "Bank yang benar-benar memiliki datamu akan selalu menyapa dengan nama lengkap sesuai rekening. Sapaan generik seperti ini menandakan email dikirim massal ke banyak target sekaligus.", "points": 100, "competency": "threat_recognition" },
      { "id": "grammar", "label": "Mohon segera dilakukan konfirmasi data anda", "explanation": "Struktur kalimat ini terasa kaku dan tidak lazim untuk komunikasi resmi perbankan berbahasa Indonesia. Email resmi selalu melalui proofreading ketat sebelum dikirim ke nasabah.", "points": 80, "competency": "threat_recognition" },
      { "id": "data_request", "label": "Balas email ini dengan Nomor Kartu, Tanggal Kadaluarsa, dan Kode OTP yang baru saja Anda terima untuk melanjutkan verifikasi.", "explanation": "Bank, aplikasi, atau layanan resmi mana pun TIDAK PERNAH meminta nomor kartu lengkap, CVV, atau kode OTP melalui email atau chat. Kode OTP hanya untuk kamu sendiri - membagikannya sama saja menyerahkan akses penuh ke rekeningmu kepada penipu.", "points": 130, "competency": "privacy_awareness" }
    ],
    "trapAction": {
      "id": "fake_cta_click",
      "description": "Mengklik tombol Konfirmasi Data Sekarang sebelum menandai link tersebut sebagai red flag",
      "failsScenario": true
    },
    "inbox": [
      { "id": "phishing", "from": "Layanan Nasabah Mandiri", "email": "cs@mandiri-verifikasi.net", "subject": "Konfirmasi Data Wajib - Rekening Anda Terindikasi Bermasalah", "suspicious": true }
    ]
  }'::jsonb
)
on conflict (slug, version) do nothing;

-- ============================================================
-- password-mix beginner variant: same 8 universal password rules (they're
-- general best practice, not account-specific, so reuse is intentional —
-- not duplication), different account contexts so replaying the game
-- shows different rounds/hints.
--
-- IMPORTANT: PasswordGame.tsx renders a FIXED app-skin mockup by round
-- POSITION, not derived from content — round 1 is always an Instagram/Meta
-- signup mockup, round 2 is always a Google account-signup mockup, round 3
-- is always a BCA Mobile banking mockup (see renderMockupUI in
-- src/components/PasswordGame.tsx). Any new variant's round order must
-- respect that fixed chrome: round 1 = a social-media-flavored account,
-- round 2 = an email/Google-account-flavored account, round 3 = a
-- banking/fintech-flavored account — otherwise the account name shown
-- won't match the mockup it appears inside.
-- ============================================================
insert into public.scenarios (game_key, slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'password-mix',
  'password-mix-campus',
  1,
  'Password Mix',
  'Varian: konteks akun kampus, media sosial, dan dompet digital.',
  'password',
  'beginner',
  array['security_habits'],
  'published',
  'GenSiaga (variant content)',
  '{
    "timeLimitSeconds": 90,
    "checks": [
      { "id": "length8", "label": "Minimal 8 karakter", "points": 30, "tip": "Password yang lebih panjang jauh lebih sulit dibobol.", "rule": { "type": "minLength", "value": 8 } },
      { "id": "length12", "label": "12+ karakter (bonus)", "points": 40, "tip": "12 karakter membutuhkan jutaan tahun untuk brute-force.", "rule": { "type": "minLength", "value": 12 } },
      { "id": "uppercase", "label": "Huruf besar (A-Z)", "points": 25, "tip": "Campuran huruf besar memperbanyak kombinasi yang mungkin.", "rule": { "type": "regex", "pattern": "[A-Z]" } },
      { "id": "lowercase", "label": "Huruf kecil (a-z)", "points": 25, "tip": "Variasi karakter membuat password lebih unpredictable.", "rule": { "type": "regex", "pattern": "[a-z]" } },
      { "id": "number", "label": "Angka (0-9)", "points": 25, "tip": "Angka menambah complexity, tapi jangan hanya di akhir!", "rule": { "type": "regex", "pattern": "[0-9]" } },
      { "id": "special", "label": "Karakter spesial (!@#$%)", "points": 35, "tip": "Simbol membuat password hampir mustahil ditebak dictionary attack.", "rule": { "type": "regex", "pattern": "[^a-zA-Z0-9]" } },
      { "id": "no_common", "label": "Bukan password umum", "points": 30, "tip": "Password umum ada di setiap wordlist hacker.", "rule": { "type": "notInList", "values": ["password", "123456", "qwerty", "admin", "letmein", "welcome", "monkey", "master", "dragon", "login", "abc123", "password123"] } },
      { "id": "no_sequence", "label": "Tidak ada urutan beruntun", "points": 30, "tip": "Urutan seperti 123 atau abc mudah ditebak.", "rule": { "type": "noRepeatOrSequence" } }
    ],
    "rounds": [
      { "id": 1, "scenario": "Buat password untuk akun media sosial", "account": "TikTok", "hint": "Akun dengan banyak followers jadi target utama peretas.", "minScore": 100, "icon": "🎵" },
      { "id": 2, "scenario": "Amankan akun email kampus (SIAKAD) kamu", "account": "Email Kampus", "hint": "Jangan gunakan NIM atau tanggal lahir!", "minScore": 160, "icon": "🎓" },
      { "id": 3, "scenario": "Lindungi dompet digital kamu", "account": "GoPay", "hint": "Dompet digital menyimpan uang asli, gunakan passphrase yang kuat!", "minScore": 200, "icon": "💳" }
    ]
  }'::jsonb
)
on conflict (slug, version) do nothing;

-- ============================================================
-- 2fa-quest beginner variant: different services, same
-- points/time/otpLength pattern per slot as v1 for fairness within tier.
-- ============================================================
insert into public.scenarios (game_key, slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  '2fa-quest',
  '2fa-quest-campus',
  1,
  '2FA Quest',
  'Varian: konteks kampus, dompet digital, dan pembayaran QRIS.',
  '2fa',
  'beginner',
  array['response_readiness'],
  'published',
  'GenSiaga (variant content)',
  '{
    "challenges": [
      { "id": 1, "title": "Login ke SIAKAD", "description": "Konfirmasi login dari perangkat baru ke akun kampus.", "service": "SIAKAD", "icon": "🎓", "otpLength": 6, "timeLimitSeconds": 30, "points": 100 },
      { "id": 2, "title": "Ubah PIN ShopeePay", "description": "Verifikasi perubahan PIN dompet digital.", "service": "ShopeePay", "icon": "💳", "otpLength": 6, "timeLimitSeconds": 20, "points": 150 },
      { "id": 3, "title": "Perangkat Baru WhatsApp", "description": "Konfirmasi WhatsApp Web di perangkat baru.", "service": "WhatsApp", "icon": "💬", "otpLength": 6, "timeLimitSeconds": 25, "points": 120 },
      { "id": 4, "title": "Akses VPN Kantor", "description": "Verifikasi akses jarak jauh ke jaringan kantor.", "service": "VPN Kantor", "icon": "☁️", "otpLength": 8, "timeLimitSeconds": 15, "points": 200 },
      { "id": 5, "title": "Otorisasi QRIS Besar", "description": "Konfirmasi pembayaran QRIS Rp 10.000.000.", "service": "QRIS Merchant", "icon": "🏧", "otpLength": 6, "timeLimitSeconds": 12, "points": 250 }
    ]
  }'::jsonb
)
on conflict (slug, version) do nothing;

-- ============================================================
-- soceng-chat beginner variant: a different scam archetype (fake lottery
-- asking for a "verification" OTP) with a deeper 4-node tree than v1's 3
-- nodes, addressing the "single linear dialogue, limited branching"
-- weakness as content rather than a code change.
-- ============================================================
insert into public.scenarios (game_key, slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'soceng-chat',
  'soceng-chat-undian',
  1,
  'SocEng Chat',
  'Varian: modus undian berhadiah palsu yang berujung meminta kode OTP.',
  'social_engineering',
  'beginner',
  array['decision_accuracy'],
  'published',
  'GenSiaga (variant content)',
  '{
    "timeLimitSeconds": 90,
    "startNode": "start",
    "winPoints": 350,
    "nodes": [
      {
        "id": "start",
        "messages": [
          { "text": "Selamat kak {{guestName}}! Nomor anda terpilih sebagai pemenang Undian Peduli tahap 3 dari program CSR bank.", "delay": 1500 },
          { "text": "Hadiahnya sebesar Rp 25.000.000 tunai, kami hanya perlu verifikasi data penerima.", "delay": 1500 },
          { "text": "Boleh kirimkan foto KTP dan nomor rekening untuk proses pencairan?", "delay": 1500 }
        ],
        "options": [
          { "text": "Wah baik, ini KTP dan rekening saya.", "nextNode": "lose_data", "action": "lose" },
          { "text": "Ini undian apa ya, saya tidak pernah daftar undian.", "nextNode": "ask_proof" },
          { "text": "[LAPOR & BLOKIR NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      {
        "id": "ask_proof",
        "messages": [
          { "text": "Ini program resmi kak, nomor kakak otomatis ikut dari transaksi bulan lalu.", "delay": 2000 },
          { "text": "Sertifikat_Pemenang_Resmi.pdf", "delay": 500, "isApk": true },
          { "text": "Silakan cek sertifikatnya, hadiah akan hangus jika tidak dikonfirmasi hari ini juga.", "delay": 1500 }
        ],
        "options": [
          { "text": "Oh oke, saya kirim data saya sekarang.", "nextNode": "lose_data", "action": "lose" },
          { "text": "Kalau resmi, kenapa harus terburu-buru begini?", "nextNode": "ask_why_otp" },
          { "text": "[BLOKIR NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      {
        "id": "ask_why_otp",
        "messages": [
          { "text": "Itu SOP standar pencairan dana kak, supaya cepat kami butuh kode OTP dari SMS yang masuk ke HP kakak.", "delay": 2000 },
          { "text": "Kode itu bukan untuk transfer keluar kok, hanya untuk konfirmasi terima dana saja.", "delay": 2000 }
        ],
        "options": [
          { "text": "Baik, ini kode OTP yang baru masuk.", "nextNode": "lose_data", "action": "lose" },
          { "text": "Kalau cuma terima dana, seharusnya tidak butuh OTP sama sekali.", "nextNode": "ask_official" },
          { "text": "[BLOKIR NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      {
        "id": "ask_official",
        "messages": [
          { "text": "Terserah kakak sih, tapi kalau hadiah hangus karena tidak dikonfirmasi ya itu resiko kakak sendiri.", "delay": 2000 },
          { "text": "Ini kesempatan terakhir sebelum sistem otomatis membatalkan hadiahnya.", "delay": 1500 }
        ],
        "options": [
          { "text": "Yaudah deh, saya kirim OTP-nya sekarang.", "nextNode": "lose_data", "action": "lose" },
          { "text": "[BLOKIR & LAPORKAN NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      { "id": "win_block", "messages": [], "options": [] },
      { "id": "lose_data", "messages": [], "options": [] }
    ]
  }'::jsonb
)
on conflict (slug, version) do nothing;

-- ============================================================
-- Educator RPCs: both enumerated published scenarios one row per slug,
-- which would now double/triple-count variants as separate "scenarios" and
-- silently corrupt cohort completion rates. Both are regrouped by
-- game_key. Return shape (JSON keys, including reusing "slug" for the
-- game_key value) is unchanged, so no client code changes.
-- ============================================================
create or replace function public.get_cohort_analytics(p_cohort_id uuid)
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

  -- Per-GAME completion rate (grouped by game_key, not by row — a game may
  -- have several interchangeable scenario variants/tiers now; a student
  -- who played any one of them has "completed" that game).
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', gk.game_key,
    'title', gk.title,
    'completed_count', (
      select count(distinct a.user_id)
      from public.attempts a
      join public.scenarios s on s.id = a.scenario_id
      where s.game_key = gk.game_key
        and a.user_id in (select student_id from public.cohort_memberships where cohort_id = p_cohort_id)
    )
  ) order by gk.game_key), '[]'::jsonb) into v_scenarios
  from (
    select game_key, min(title) as title
    from public.scenarios
    where status = 'published'
    group by game_key
  ) gk;

  return jsonb_build_object(
    'student_count', v_student_count,
    'dimensions', coalesce(v_dimensions, '{}'::jsonb),
    'scenarios', v_scenarios
  );
end;
$$;

create or replace function public.get_cohort_student_detail(p_cohort_id uuid)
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
          'slug', gk.game_key,
          'title', gk.title,
          'completed', exists (
            select 1 from public.attempts a
            join public.scenarios s2 on s2.id = a.scenario_id
            where s2.game_key = gk.game_key and a.user_id = cm.student_id
          )
        ) order by gk.game_key), '[]'::jsonb)
        from (
          select game_key, min(title) as title
          from public.scenarios
          where status = 'published'
          group by game_key
        ) gk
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
