-- Fixes a content bug in the password-mix-campus variant seeded by 0010:
-- PasswordGame.tsx renders a FIXED app-skin mockup by round POSITION, not
-- derived from content (round 1 = Instagram/Meta signup mockup, round 2 =
-- Google account-signup mockup, round 3 = BCA Mobile banking mockup — see
-- renderMockupUI in src/components/PasswordGame.tsx). The variant's
-- original round order put "Email Kampus" in round 1 (Instagram-skinned)
-- and "TikTok" in round 2 (Google-skinned), which is backwards. This swaps
-- them so round 1 = TikTok (social, matches the Instagram-style mockup)
-- and round 2 = Email Kampus (matches the Google account-signup mockup).
-- Round 3 (GoPay, banking-flavored) already matched the BCA Mobile mockup
-- and is unchanged.

update public.scenarios
set content = jsonb_set(
  content,
  '{rounds}',
  '[
    { "id": 1, "scenario": "Buat password untuk akun media sosial", "account": "TikTok", "hint": "Akun dengan banyak followers jadi target utama peretas.", "minScore": 100, "icon": "🎵" },
    { "id": 2, "scenario": "Amankan akun email kampus (SIAKAD) kamu", "account": "Email Kampus", "hint": "Jangan gunakan NIM atau tanggal lahir!", "minScore": 160, "icon": "🎓" },
    { "id": 3, "scenario": "Lindungi dompet digital kamu", "account": "GoPay", "hint": "Dompet digital menyimpan uang asli, gunakan passphrase yang kuat!", "minScore": 200, "icon": "💳" }
  ]'::jsonb
)
where slug = 'password-mix-campus' and version = 1;
