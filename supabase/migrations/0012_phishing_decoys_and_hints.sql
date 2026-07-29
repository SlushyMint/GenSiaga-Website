-- Makes Phishing Net a real judgment exercise instead of a hover-sweep.
--
-- The problem this fixes: only the 5 real red flags were clickable, so the
-- mouse cursor turned into a hand over exactly the answers and they
-- highlighted on hover. A player could find all 5 without reading a word.
-- Meanwhile scorePhishingNetAttempt already computed incorrectIndicatorIds,
-- but the UI could never produce one, so guessing was free and that whole
-- scoring branch was unreachable.
--
-- `decoys` are innocent phrases rendered *identically* to real flags, so
-- hover and cursor stop giving anything away. Clicking one costs points and
-- shows why it's actually fine — a mistake still teaches. They're embedded
-- into the body copy with an inline [[d:id]]...[[/]] marker parsed by
-- src/lib/scenarios/parseBodyLine.ts (deliberately not HTML: this text is
-- DB-driven and must never reach dangerouslySetInnerHTML).
--
-- `hintPenalty` is what one hint costs; the scorer charges per hintsUsed,
-- which finally gives the long-unused attempts.hints_used column meaning.
--
-- All additive jsonb merges — warningSigns, trapAction and inbox untouched.

-- ============================================================
-- phishing-net v1 (BCA)
-- ============================================================
update public.scenarios
set content = content || '{
  "hintPenalty": 25,
  "decoys": [
    { "id": "bca_unusual_login", "label": "aktivitas login yang tidak biasa", "explanation": "Ini justru WAJAR ada di email keamanan asli. Bank memang mengirim notifikasi saat ada login dari perangkat baru. Yang menentukan email ini palsu bukan kalimat ini, melainkan domain pengirim, tautan singkat, dan tekanan waktunya. Fokuslah pada hal-hal yang bisa diverifikasi, bukan pada kalimat yang terdengar menakutkan.", "penalty": 50 },
    { "id": "bca_verify_identity", "label": "verifikasi identitas pemilik akun", "explanation": "Verifikasi identitas sendiri adalah proses yang normal dan memang dilakukan bank. Yang berbahaya adalah CARA-nya: lewat tautan di email, bukan lewat aplikasi resmi atau call center yang kamu hubungi sendiri.", "penalty": 50 },
    { "id": "bca_address", "label": "Menara BCA, Grand Indonesia", "explanation": "Alamat kantor asli di bagian bawah email bukan tanda bahaya. Penipu sangat mudah menyalin alamat resmi dari situs bank, jadi kehadirannya tidak membuktikan apa pun — baik atau buruk.", "penalty": 40 }
  ]
}'::jsonb
where slug = 'phishing-net' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,bodyIntroLines}',
  '[
    "Kami dari Tim Keamanan Bank Central Asia (BCA) ingin menginformasikan bahwa sistem kami telah mendeteksi [[d:bca_unusual_login]]aktivitas login yang tidak biasa[[/]] pada akun Anda dari perangkat yang tidak dikenal.",
    "Untuk melindungi keamanan akun Anda, kami perlu melakukan [[d:bca_verify_identity]]verifikasi identitas pemilik akun[[/]]."
  ]'::jsonb
)
where slug = 'phishing-net' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,signatureLines}',
  '[
    "PT Bank Central Asia Tbk - [[d:bca_address]]Menara BCA, Grand Indonesia[[/]]",
    "Jl. M.H. Thamrin No.1, Jakarta 10310",
    "(c) 2025 Bank Central Asia. All rights reserved."
  ]'::jsonb
)
where slug = 'phishing-net' and version = 1;

-- ============================================================
-- phishing-net-ewallet (ShopeePay)
-- ============================================================
update public.scenarios
set content = content || '{
  "hintPenalty": 25,
  "decoys": [
    { "id": "sp_cashback", "label": "saldo cashback yang belum diklaim", "explanation": "Cashback yang belum diklaim memang hal yang biasa di aplikasi e-wallet. Yang membuat email ini penipuan bukan adanya cashback, tapi tautan pendek dan tenggat 3 jam yang memaksamu buru-buru. Klaim yang asli selalu bisa kamu buka sendiri lewat aplikasi.", "penalty": 50 },
    { "id": "sp_birthday_promo", "label": "promo ulang tahun aplikasi", "explanation": "Promo ulang tahun adalah kampanye pemasaran yang sangat umum dan nyata. Penipu sengaja memakai konteks yang terdengar masuk akal supaya kamu tidak curiga. Yang perlu kamu periksa tetap domain pengirim dan tautannya.", "penalty": 40 },
    { "id": "sp_address", "label": "Menara Bosowa, Jakarta Selatan", "explanation": "Alamat kantor di bagian penutup mudah sekali disalin dari situs resmi. Keberadaannya tidak membuktikan email ini asli, dan juga bukan tanda bahaya tersendiri.", "penalty": 40 }
  ]
}'::jsonb
where slug = 'phishing-net-ewallet' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,bodyIntroLines}',
  '[
    "Kami dari Tim ShopeePay ingin menginformasikan bahwa Anda memiliki [[d:sp_cashback]]saldo cashback yang belum diklaim[[/]] dari [[d:sp_birthday_promo]]promo ulang tahun aplikasi[[/]].",
    "Klaim dapat dilakukan langsung melalui tautan verifikasi di bawah ini."
  ]'::jsonb
)
where slug = 'phishing-net-ewallet' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,signatureLines}',
  '[
    "PT Shopee International Indonesia - [[d:sp_address]]Menara Bosowa, Jakarta Selatan[[/]]",
    "Jl. Jend. Sudirman Kav. 25, Jakarta 12920",
    "(c) 2025 ShopeePay. All rights reserved."
  ]'::jsonb
)
where slug = 'phishing-net-ewallet' and version = 1;

-- ============================================================
-- phishing-net-databank (Mandiri, intermediate tier)
-- More decoys than the beginner tiers: at this level the learner should be
-- separating "sounds alarming" from "is actually verifiable evidence".
-- ============================================================
update public.scenarios
set content = content || '{
  "hintPenalty": 35,
  "decoys": [
    { "id": "md_suspicious_txn", "label": "transaksi mencurigakan", "explanation": "Peringatan transaksi mencurigakan adalah fitur keamanan yang nyata dan sering dikirim bank asli. Kalimat ini sendiri bukan bukti penipuan — buktinya ada di domain pengirim, tautan singkat, dan permintaan data sensitifnya.", "penalty": 60 },
    { "id": "md_unusual_location", "label": "lokasi yang tidak biasa", "explanation": "Deteksi lokasi login yang tidak biasa memang dipakai sistem keamanan bank sungguhan. Penipu meminjam bahasa keamanan asli supaya emailnya terdengar sah. Periksa hal yang bisa diverifikasi, bukan yang terdengar teknis.", "penalty": 60 },
    { "id": "md_branch_office", "label": "verifikasi manual di kantor cabang", "explanation": "Menyebut kantor cabang justru terdengar meyakinkan, dan verifikasi di cabang memang prosedur asli. Ironisnya, datang ke cabang atau menelepon call center resmi adalah persis cara AMAN memastikan email seperti ini — jadi kalimat ini bukan tanda bahaya.", "penalty": 50 },
    { "id": "md_address", "label": "Plaza Mandiri, Jakarta Selatan", "explanation": "Alamat kantor pusat tersedia bebas di internet dan sangat mudah disalin penipu. Kehadirannya tidak menambah maupun mengurangi kecurigaan.", "penalty": 45 }
  ]
}'::jsonb
where slug = 'phishing-net-databank' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,bodyIntroLines}',
  '[
    "Kami dari Layanan Nasabah Bank Mandiri menginformasikan bahwa sistem mendeteksi [[d:md_suspicious_txn]]transaksi mencurigakan[[/]] pada rekening Anda dari [[d:md_unusual_location]]lokasi yang tidak biasa[[/]].",
    "Demi keamanan dana Anda, kami memerlukan konfirmasi data secara langsung melalui email ini."
  ]'::jsonb
)
where slug = 'phishing-net-databank' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,disclaimerText}',
  '"Apabila konfirmasi tidak diterima dalam waktu yang ditentukan, seluruh akses rekening akan dibekukan sampai [[d:md_branch_office]]verifikasi manual di kantor cabang[[/]]."'::jsonb
)
where slug = 'phishing-net-databank' and version = 1;

update public.scenarios
set content = jsonb_set(
  content,
  '{narrative,signatureLines}',
  '[
    "PT Bank Mandiri (Persero) Tbk - [[d:md_address]]Plaza Mandiri, Jakarta Selatan[[/]]",
    "Jl. Jend. Gatot Subroto Kav. 36-38, Jakarta 12190",
    "(c) 2025 Bank Mandiri. All rights reserved."
  ]'::jsonb
)
where slug = 'phishing-net-databank' and version = 1;
