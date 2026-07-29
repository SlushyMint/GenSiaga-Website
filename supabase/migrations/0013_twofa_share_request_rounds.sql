-- Makes 2FA Quest teach OTP *safety*, not just memorization.
--
-- Before this, every round was the same: memorize a code, type it back.
-- That measures short-term memory and typing speed. The lesson that
-- actually matters — never give your OTP to anyone, no matter who they
-- claim to be — was not tested anywhere in the game.
--
-- This adds a second round kind, "share_request": the code arrives, then
-- someone messages asking for it. Refusing is correct. Those rounds carry
-- different competencies (decision_accuracy + privacy_awareness) than the
-- typing rounds (response_readiness) — being quick to hand a scammer your
-- code is not "readiness". See scoreTwoFAAttempt in src/lib/scoring/twoFA.ts.
--
-- target_competencies is widened accordingly so the recommendation engine
-- can route learners here for privacy/decision gaps, not only readiness.
--
-- Additive: existing challenges keep no `kind` field and default to
-- "entry", so their behavior and scoring are unchanged.

-- ============================================================
-- 2fa-quest (original: Gmail / BCA / Tokopedia / Cloud / Crypto)
-- Two scam rounds inserted after the player has done a couple of honest
-- verifications — the contrast is the teaching moment.
-- ============================================================
update public.scenarios
set
  target_competencies = array['response_readiness', 'decision_accuracy', 'privacy_awareness'],
  -- Session budget now lives in content (TwoFAGame seeds the clock from it).
  -- The old hardcoded 45s was sized for 5 typing rounds; 7 rounds, two of
  -- which require reading a scam message, need materially more.
  content = jsonb_set(
    content,
    '{challenges}',
    '[
      { "id": 1, "title": "Login ke Email", "description": "Konfirmasi login dari perangkat baru ke akunmu.", "service": "Gmail", "icon": "📧", "otpLength": 6, "timeLimitSeconds": 30, "points": 100 },
      { "id": 2, "title": "Transfer Bank", "description": "Verifikasi transfer Rp 5.000.000 ke rekening baru.", "service": "BCA Mobile", "icon": "🏦", "otpLength": 6, "timeLimitSeconds": 20, "points": 150 },
      { "id": 6, "title": "Pesan Masuk", "description": "Sebuah kode baru saja dikirim ke HP-mu, lalu pesan ini datang.", "service": "WhatsApp", "icon": "💬", "otpLength": 6, "timeLimitSeconds": 20, "points": 200, "kind": "share_request", "requestSender": "+62 813-5521-9087 (mengaku CS BCA)", "requestMessage": "Selamat siang Bapak/Ibu. Kami dari tim keamanan BCA mendeteksi percobaan transaksi di akun Anda. Untuk membatalkannya, mohon kirimkan 6 digit kode yang baru saja masuk ke nomor Anda. Kode ini hanya untuk verifikasi pembatalan.", "requestExplanation": "Bank, e-commerce, dan layanan resmi mana pun TIDAK PERNAH meminta kode OTP — lewat telepon, SMS, chat, atau email. Kode itu satu-satunya hal yang menghalangi orang lain masuk ke akunmu. Siapa pun yang memintanya sedang mencoba masuk, bukan membantumu. Kalau ragu, tutup percakapan dan hubungi call center resmi lewat nomor di aplikasi atau kartu, bukan nomor yang mengirim pesan." },
      { "id": 3, "title": "Ganti Password", "description": "Konfirmasi perubahan password akun marketplace.", "service": "Tokopedia", "icon": "🛒", "otpLength": 6, "timeLimitSeconds": 25, "points": 120 },
      { "id": 7, "title": "Telepon Mendesak", "description": "Kode dikirim, lalu masuk pesan dari nomor tak dikenal.", "service": "Cloud Console", "icon": "☁️", "otpLength": 6, "timeLimitSeconds": 20, "points": 200, "kind": "share_request", "requestSender": "+62 878-2210-4456 (mengaku admin IT kantor)", "requestMessage": "Halo, ini dari tim IT. Server kantor sedang bermasalah dan akun Anda harus di-reset sekarang juga sebelum jam 5. Tolong bacakan kode verifikasi yang baru masuk ya, saya tunggu. Ini urgent, atasan Anda sudah menanyakan.", "requestExplanation": "Perhatikan polanya: otoritas palsu (mengaku IT), tekanan waktu (sebelum jam 5), dan tekanan sosial (atasan sudah menanyakan). Itu rekayasa sosial, bukan prosedur IT. Tim IT asli tidak butuh OTP pribadimu untuk mengelola sistem, dan tidak akan pernah memintanya lewat chat. Verifikasi lewat kanal internal resmi sebelum memberikan apa pun." },
      { "id": 4, "title": "Akses Admin Panel", "description": "Verifikasi akses ke panel kontrol server.", "service": "Cloud Console", "icon": "☁️", "otpLength": 8, "timeLimitSeconds": 15, "points": 200 },
      { "id": 5, "title": "Penarikan Crypto", "description": "Konfirmasi withdrawal 0.5 BTC ke external wallet.", "service": "Crypto Exchange", "icon": "₿", "otpLength": 6, "timeLimitSeconds": 12, "points": 250 }
    ]'::jsonb
  ) || '{ "timeLimitSeconds": 150 }'::jsonb
where slug = '2fa-quest' and version = 1;

-- ============================================================
-- 2fa-quest-campus (variant: SIAKAD / ShopeePay / WhatsApp / VPN / QRIS)
-- One scam round, using the campus context students actually live in.
-- ============================================================
update public.scenarios
set
  target_competencies = array['response_readiness', 'decision_accuracy', 'privacy_awareness'],
  content = jsonb_set(
    content,
    '{challenges}',
    '[
      { "id": 1, "title": "Login ke SIAKAD", "description": "Konfirmasi login dari perangkat baru ke akun kampus.", "service": "SIAKAD", "icon": "🎓", "otpLength": 6, "timeLimitSeconds": 30, "points": 100 },
      { "id": 2, "title": "Ubah PIN ShopeePay", "description": "Verifikasi perubahan PIN dompet digital.", "service": "ShopeePay", "icon": "💳", "otpLength": 6, "timeLimitSeconds": 20, "points": 150 },
      { "id": 6, "title": "Chat dari Senior", "description": "Kode masuk ke HP-mu, lalu chat ini datang.", "service": "WhatsApp", "icon": "💬", "otpLength": 6, "timeLimitSeconds": 20, "points": 200, "kind": "share_request", "requestSender": "+62 856-7781-2390 (mengaku panitia himpunan)", "requestMessage": "Halo! Ini panitia acara himpunan ya. Kamu didaftarkan jadi peserta, tapi sistemnya minta verifikasi. Barusan ada kode masuk ke nomor kamu kan? Kirim ke sini ya biar aku daftarkan, soalnya kuotanya tinggal 3 lagi.", "requestExplanation": "Modus ini sengaja memakai identitas yang terasa akrab (senior, panitia, teman satu grup) supaya kamu sungkan menolak. Pendaftaran acara tidak pernah butuh OTP pribadimu — kode itu milik akunmu, bukan milik panitia. Kalau benar ada acara, konfirmasi langsung ke orangnya lewat kontak yang kamu sudah punya, jangan lewat nomor yang tiba-tiba menghubungi." },
      { "id": 3, "title": "Perangkat Baru WhatsApp", "description": "Konfirmasi WhatsApp Web di perangkat baru.", "service": "WhatsApp", "icon": "💬", "otpLength": 6, "timeLimitSeconds": 25, "points": 120 },
      { "id": 4, "title": "Akses VPN Kantor", "description": "Verifikasi akses jarak jauh ke jaringan kantor.", "service": "VPN Kantor", "icon": "☁️", "otpLength": 8, "timeLimitSeconds": 15, "points": 200 },
      { "id": 5, "title": "Otorisasi QRIS Besar", "description": "Konfirmasi pembayaran QRIS Rp 10.000.000.", "service": "QRIS Merchant", "icon": "🏧", "otpLength": 6, "timeLimitSeconds": 12, "points": 250 }
    ]'::jsonb
  ) || '{ "timeLimitSeconds": 130 }'::jsonb
where slug = '2fa-quest-campus' and version = 1;
