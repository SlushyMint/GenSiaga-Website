-- Migrates Password Mix, 2FA Quest, and SocEng Chat onto the same
-- scenario/attempt/competency engine that Phishing Net already uses (see
-- 0002_core_learning_schema.sql). No schema changes here — only new seed
-- rows in the existing public.scenarios table. Only scoring-relevant data
-- moves into `content`; each component's UI chrome (mockup phones, chat
-- bubbles, etc.) stays as component presentation.

-- ============================================================
-- Password Mix: 3 rounds, each password re-checked against the same 8
-- rules. Migrated from the hardcoded CHECKS/CHALLENGES arrays in
-- src/components/PasswordGame.tsx.
-- Targets: security_habits (strong password creation).
-- ============================================================
insert into public.scenarios (slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'password-mix',
  1,
  'Password Mix',
  'Racik kata sandi yang kuat dan tahan serangan brute-force. Pelajari formula password yang aman!',
  'password',
  'intermediate',
  array['security_habits'],
  'published',
  'GenSiaga (migrated from V1 hardcoded content)',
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
      { "id": "no_sequence", "label": "Tidak ada urutan beruntun", "points": 30, "tip": "Urutan seperti ''123'' atau ''abc'' mudah ditebak.", "rule": { "type": "noRepeatOrSequence" } }
    ],
    "rounds": [
      { "id": 1, "scenario": "Buat password untuk akun media sosial", "account": "Instagram", "hint": "Jangan gunakan nama atau tanggal lahir!", "minScore": 100, "icon": "📱" },
      { "id": 2, "scenario": "Amankan akun email utama kamu", "account": "Gmail", "hint": "Email adalah kunci semua akun — buat ekstra kuat!", "minScore": 160, "icon": "📧" },
      { "id": 3, "scenario": "Lindungi akun bank digital", "account": "BCA Mobile", "hint": "Akun finansial butuh password terkuat. Gunakan passphrase!", "minScore": 200, "icon": "🏦" }
    ]
  }'::jsonb
);

-- ============================================================
-- 2FA Quest: 5 timed OTP-entry challenges. Migrated from the hardcoded
-- CHALLENGES array in src/components/TwoFAGame.tsx. The OTP code itself
-- stays randomly generated client-side per round (ephemeral, not
-- pre-authored content) — only the challenge metadata (points, time
-- limits) is data-driven now.
-- Targets: response_readiness (reacting correctly under time pressure).
-- ============================================================
insert into public.scenarios (slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  '2fa-quest',
  1,
  '2FA Quest',
  'Amankan akunmu dengan Two-Factor Authentication sebelum waktu habis.',
  '2fa',
  'intermediate',
  array['response_readiness'],
  'published',
  'GenSiaga (migrated from V1 hardcoded content)',
  '{
    "challenges": [
      { "id": 1, "title": "Login ke Email", "description": "Konfirmasi login dari perangkat baru ke akunmu.", "service": "Gmail", "icon": "📧", "otpLength": 6, "timeLimitSeconds": 30, "points": 100 },
      { "id": 2, "title": "Transfer Bank", "description": "Verifikasi transfer Rp 5.000.000 ke rekening baru.", "service": "BCA Mobile", "icon": "🏦", "otpLength": 6, "timeLimitSeconds": 20, "points": 150 },
      { "id": 3, "title": "Ganti Password", "description": "Konfirmasi perubahan password akun marketplace.", "service": "Tokopedia", "icon": "🛒", "otpLength": 6, "timeLimitSeconds": 25, "points": 120 },
      { "id": 4, "title": "Akses Admin Panel", "description": "Verifikasi akses ke panel kontrol server.", "service": "Cloud Console", "icon": "☁️", "otpLength": 8, "timeLimitSeconds": 15, "points": 200 },
      { "id": 5, "title": "Penarikan Crypto", "description": "Konfirmasi withdrawal 0.5 BTC ke external wallet.", "service": "Crypto Exchange", "icon": "₿", "otpLength": 6, "timeLimitSeconds": 12, "points": 250 }
    ]
  }'::jsonb
);

-- ============================================================
-- SocEng Chat: branching dialogue tree (courier/APK scam). Migrated from
-- the hardcoded DIALOGUE_TREE in src/components/SocEngGame.tsx. The
-- outcome is fully server-replayable from this content — see
-- src/lib/scoring/socEng.ts. "{{guestName}}" is a display-only token
-- substituted client-side, never used in scoring.
-- Targets: decision_accuracy (a single win/lose decision path, no partial
-- credit — doesn't warrant a separate threat_recognition claim).
-- ============================================================
insert into public.scenarios (slug, version, title, description, category, difficulty, target_competencies, status, author, content)
values (
  'soceng-chat',
  1,
  'SocEng Chat',
  'Identifikasi manipulasi psikologis via chat. Jangan terkecoh penipu bermodus pengiriman paket!',
  'social_engineering',
  'intermediate',
  array['decision_accuracy'],
  'published',
  'GenSiaga (migrated from V1 hardcoded content)',
  '{
    "timeLimitSeconds": 90,
    "startNode": "start",
    "winPoints": 350,
    "nodes": [
      {
        "id": "start",
        "messages": [
          { "text": "Pagi kak, benar atas nama {{guestName}}? Ini dari J&T Express paketnya mau di antar.", "delay": 1500 },
          { "text": "Minta tolong di cek dulu resinya sudah benar apa belum ya 🙏", "delay": 1500 },
          { "text": "Cek resi 👉", "delay": 1000 },
          { "text": "Resi_J&T_Express.apk", "delay": 500, "isApk": true }
        ],
        "options": [
          { "text": "Wah oke mas, saya download resinya.", "nextNode": "lose_apk", "action": "lose" },
          { "text": "Loh kok bentuk filenya .apk mas? Biasanya kan dikirim foto / link web.", "nextNode": "ask_why_apk" },
          { "text": "[LAPOR & BLOKIR NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      {
        "id": "ask_why_apk",
        "messages": [
          { "text": "Itu sistem baru dari kantor pusat kak 😅", "delay": 2000 },
          { "text": "Langsung di download dan izinkan instalasi aja biar otomatis ngebuka foto paketnya. Aman kok.", "delay": 2000 }
        ],
        "options": [
          { "text": "Oh sistem baru ya, baiklah saya install.", "nextNode": "lose_apk", "action": "lose" },
          { "text": "Ah penipu ya kamu! Berkedok kurir. [BLOKIR]", "nextNode": "win_block", "action": "win" },
          { "text": "Bisa kirim foto resinya langsung lewat WA aja ngga mas? Saya gamau install apk aneh.", "nextNode": "ask_photo" }
        ]
      },
      {
        "id": "ask_photo",
        "messages": [
          { "text": "Aduh fitur HP saya lagi error kak gabisa ngirim gambar 😭", "delay": 2000 },
          { "text": "Tolong di pakai apknya aja kak, aplikasinya kecil kok cuma buat cek resi.", "delay": 2000 }
        ],
        "options": [
          { "text": "Yauda deh saya install.", "nextNode": "lose_apk", "action": "lose" },
          { "text": "[BLOKIR NOMOR]", "nextNode": "win_block", "action": "win" }
        ]
      },
      { "id": "win_block", "messages": [], "options": [] },
      { "id": "lose_apk", "messages": [], "options": [] }
    ]
  }'::jsonb
);
