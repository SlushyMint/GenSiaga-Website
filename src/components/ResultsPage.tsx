"use client";

import { useGame, type GameId } from "@/context/GameContext";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Trophy, Zap, Target, Award, ChevronRight, ArrowUpRight, Shield, Crown, Medal, LogIn, RotateCcw, BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getPhishingDebrief, type DebriefView } from "@/lib/ai/actions";
import confetti from "canvas-confetti";
import AppHeader from "@/components/AppHeader";
import AuroraBackground from "@/components/AuroraBackground";

const QUEST_META: Record<GameId, { subtitle: string; lossSubtitle: string; badgeName: string }> = {
  phishing: {
    subtitle: "Kamu berhasil mengidentifikasi semua red flags dan mengalahkan email phisher.",
    lossSubtitle: "Kamu belum berhasil mendeteksi semua red flags kali ini — email phishing ini berhasil mengelabuimu. Pelajari lagi dan coba sekali lagi!",
    badgeName: "Phish Hunter",
  },
  password: {
    subtitle: "Kamu berhasil meracik kata sandi yang kuat dan tahan serangan brute-force.",
    lossSubtitle: "Waktu habis sebelum semua tantangan password selesai. Pelajari pola sandi yang kuat dan coba lagi!",
    badgeName: "Password Pro",
  },
  "2fa": {
    subtitle: "Kamu berhasil mengamankan akun dengan Two-Factor Authentication sebelum waktu habis.",
    lossSubtitle: "Waktu verifikasi OTP habis. Ketepatan waktu sangat penting dalam mengamankan akun — coba lagi!",
    badgeName: "OTP Guardian",
  },
  soceng: {
    subtitle: "Kamu berhasil mengenali manipulasi psikologis dan menghindari modus penipuan pengiriman paket.",
    lossSubtitle: "Kamu terjebak modus penipuan kali ini — kenali tanda-tandanya dan coba lagi!",
    badgeName: "Scam Buster",
  },
};

/* ─── One-shot "Neon Circuit" confetti burst (green + violet) — only for a win ─── */
function useResultConfetti(fire: boolean) {
  useEffect(() => {
    if (!fire) return;
    const colors = ["#4ade80", "#a855f7", "#d946ef", "#ffffff"];
    // Two side cannons converging toward the score — a quick, one-shot pop.
    // `disableForReducedMotion` makes canvas-confetti honor the OS setting.
    const common = { particleCount: 60, startVelocity: 42, ticks: 140, scalar: 0.9, colors, disableForReducedMotion: true, zIndex: 5 };
    confetti({ ...common, angle: 60, spread: 60, origin: { x: 0, y: 0.55 } });
    confetti({ ...common, angle: 120, spread: 60, origin: { x: 1, y: 0.55 } });
    confetti({ particleCount: 50, spread: 90, startVelocity: 34, origin: { x: 0.5, y: 0.4 }, colors, disableForReducedMotion: true, zIndex: 5, scalar: 0.85 });
    return () => confetti.reset();
  }, [fire]);
}

export default function ResultsPage() {
  const { guestName, score, xp, currentGame, goToHub, lastResultWin, lastAttempt } = useGame();
  const [debrief, setDebrief] = useState<DebriefView | null>(null);
  const [displayScore, setDisplayScore] = useState(0);
  const [displayXP, setDisplayXP] = useState(0);
  const [formState, setFormState] = useState({ institution: "", email: "", submitted: false, error: "" });
  const questMeta = QUEST_META[currentGame ?? "phishing"];

  useResultConfetti(lastResultWin);

  // Animate counters
  useEffect(() => {
    const duration = 1500;
    const steps = 60;
    const interval = duration / steps;
    let step = 0;
    const t = setInterval(() => {
      step++;
      const progress = step / steps;
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.floor(score * ease));
      setDisplayXP(Math.floor(xp * ease));
      if (step >= steps) clearInterval(t);
    }, interval);
    return () => clearInterval(t);
  }, [score, xp]);

  // Post-game debrief for the flags that were missed. Optional extra: if
  // there's nothing missed, no attempt recorded, or the request fails, the
  // section simply doesn't render — same guest-friendly pattern as the
  // Hub's recommendation panel.
  useEffect(() => {
    if (!lastAttempt || lastAttempt.missedIndicatorIds.length === 0) return;
    let cancelled = false;
    getPhishingDebrief(lastAttempt.scenarioId, lastAttempt.missedIndicatorIds)
      .then((result) => {
        if (!cancelled && result.items.length > 0) setDebrief(result);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [lastAttempt]);

  const [leaderboard, setLeaderboard] = useState<{rank: number, name: string, score: number}[]>([]);
  // null = not yet determined, true = saved to the real leaderboard, false = guest (not logged in)
  const [scoreSaved, setScoreSaved] = useState<boolean | null>(null);
  const hasSubmittedRef = useRef(false);

  // Sync with Supabase Leaderboard.
  // Writes now require a logged-in account (leaderboard RLS only allows a
  // user to insert/update their own row, keyed by user_id — see
  // supabase/migrations/0001_lock_down_leaderboard_rls.sql). Guests can still
  // play and see the leaderboard; they just don't get saved to it.
  useEffect(() => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    async function syncLeaderboard() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        // 1. Fetch this account's existing score
        const { data: existingPlayer } = await supabase
          .from("leaderboard")
          .select("score")
          .eq("user_id", user.id)
          .maybeSingle();

        const previousScore = existingPlayer ? existingPlayer.score : 0;
        const newTotalScore = previousScore + score;

        // 2. Upsert updated score, scoped to this account
        if (score > 0 || !existingPlayer) {
          const displayName = guestName && guestName !== "Guest User" ? guestName : (user.email ?? "Agent");
          await supabase
            .from("leaderboard")
            .upsert({ user_id: user.id, name: displayName, score: newTotalScore }, { onConflict: "user_id" });
        }
        setScoreSaved(true);
      } else {
        setScoreSaved(false);
      }

      // 3. Fetch top scores (public read — works whether or not this player is logged in)
      const { data: topPlayers } = await supabase
        .from("leaderboard")
        .select("name, score")
        .order("score", { ascending: false })
        .limit(10);

      if (topPlayers) {
        setLeaderboard(topPlayers.map((p, i) => ({ ...p, rank: i + 1 })));
      }
    }

    syncLeaderboard();
  }, [guestName, score]);

  const PILOT_PROGRAM_EMAIL = "muhammadshumin36@gmail.com";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.institution.trim() || !formState.email.trim()) {
      setFormState((p) => ({ ...p, error: "Harap isi semua kolom sebelum submit!" }));
      return;
    }
    if (!formState.email.includes("@")) {
      setFormState((p) => ({ ...p, error: "Format email tidak valid!" }));
      return;
    }
    const subject = encodeURIComponent(`Pilot Program GenSiaga — ${formState.institution}`);
    const body = encodeURIComponent(
      `Nama Institusi: ${formState.institution}\nEmail Institusi: ${formState.email}\n\nTertarik dengan program pilot GenSiaga untuk institusi kami.`
    );
    window.location.href = `mailto:${PILOT_PROGRAM_EMAIL}?subject=${subject}&body=${body}`;
    setFormState((p) => ({ ...p, submitted: true, error: "" }));
  };

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown size={14} className="results-rank__icon results-rank__icon--gold" />;
    if (rank === 2) return <Medal size={14} className="results-rank__icon results-rank__icon--silver" />;
    if (rank === 3) return <Medal size={14} className="results-rank__icon results-rank__icon--bronze" />;
    return null;
  };

  return (
    <div className="results-root">
      <AuroraBackground variant="dual" />

      <AppHeader
        homeHref="/hub"
        displayNameOverride={guestName || undefined}
        actions={
          <button onClick={goToHub} id="btn-play-again" className="app-header__cta">
            Main Lagi
            <ChevronRight size={15} />
          </button>
        }
      />

      <div className="results-content">
        
        {/* ── Hero ── */}
        <section className="results-hero">
          <div className={`results-hero__badge ${lastResultWin ? "" : "results-hero__badge--loss"}`}>
            <Shield size={12} />
            <span>{lastResultWin ? "Quest Selesai" : "Percobaan Selesai"}</span>
          </div>
          <h1 className="results-hero__title">
            {lastResultWin ? "Luar biasa" : "Coba lagi"}, <span className="results-hero__name">{guestName}</span>!
          </h1>
          <p className="results-hero__subtitle">
            {lastResultWin ? questMeta.subtitle : questMeta.lossSubtitle}
          </p>
        </section>

        {/* ── Score Cards ── */}
        <section className="results-cards">
          <div className="results-card results-card--score">
            <div className="results-card__icon-wrap">
              <Target size={20} />
            </div>
            <div className="results-card__value">{displayScore.toLocaleString()}</div>
            <div className="results-card__label">Total Skor</div>
          </div>

          <div className="results-card results-card--xp">
            <div className="results-card__icon-wrap">
              <Zap size={20} />
            </div>
            <div className="results-card__value">+{displayXP}</div>
            <div className="results-card__label">XP Diperoleh</div>
          </div>

          <div className={`results-card results-card--badge ${lastResultWin ? "" : "results-card--badge-loss"}`}>
            <div className="results-card__badge-icon">
              {lastResultWin ? <Award size={28} /> : <RotateCcw size={28} />}
            </div>
            {lastResultWin && <div className="results-card__badge-name">{questMeta.badgeName}</div>}
            <div className="results-card__label">{lastResultWin ? "Badge Diperoleh" : "Belum Diperoleh"}</div>
            <div className="results-card__badge-tag">{lastResultWin ? "Eksklusif" : "Coba Lagi"}</div>
          </div>
        </section>

        {/* ── Post-game debrief (only when something was missed) ── */}
        {debrief && (
          <section className="results-debrief">
            <div className="results-debrief__header">
              <BookOpen size={16} className="results-debrief__icon" />
              <h2 className="results-debrief__title">Yang Terlewat</h2>
              {debrief.source === "ai" && <span className="results-debrief__ai-tag">AI</span>}
            </div>

            {/* AI wording when available; the deterministic explanations are
                always listed underneath so nothing depends on the model. */}
            {debrief.prose && <p className="results-debrief__prose">{debrief.prose}</p>}

            <ul className="results-debrief__list">
              {debrief.items.map((item, i) => (
                <li key={i} className="results-debrief__item">
                  <span className="results-debrief__item-label">{item.label}</span>
                  <span className="results-debrief__item-text">{item.explanation}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ── Leaderboard ── */}
        <section className="results-leaderboard">
          <div className="results-leaderboard__header">
            <div className="results-leaderboard__header-left">
              <Trophy size={16} className="results-leaderboard__trophy" />
              <h2 className="results-leaderboard__title">Papan Peringkat</h2>
            </div>
            <span className="results-leaderboard__live">Live</span>
          </div>

          <div className="results-leaderboard__table-wrap">
            <table className="results-leaderboard__table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Agent</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.length === 0 && (
                  <tr>
                    <td colSpan={3} className="text-center py-4 text-zinc-500 text-sm">Memuat papan peringkat...</td>
                  </tr>
                )}
                {leaderboard.map((entry, i) => {
                  const isMe = entry.name === guestName;
                  return (
                    <tr key={`${entry.name}-${i}`} className={isMe ? "results-leaderboard__me" : ""}>
                      <td className="results-leaderboard__rank">
                        {getRankIcon(entry.rank)}
                        <span className={`results-leaderboard__rank-num ${entry.rank <= 3 ? "results-leaderboard__rank-num--top" : ""}`}>
                          #{entry.rank}
                        </span>
                      </td>
                      <td>
                        <span className={`results-leaderboard__name ${isMe ? "results-leaderboard__name--me" : ""}`}>
                          {entry.name}
                          {isMe && <span className="results-leaderboard__you-tag">You</span>}
                        </span>
                      </td>
                      <td>
                        <span className={`results-leaderboard__score ${isMe ? "results-leaderboard__score--me" : ""}`}>
                          {entry.score.toLocaleString()}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── Guest score-not-saved notice ── */}
        {scoreSaved === false && (
          <div className="results-guest-banner" role="status">
            <LogIn size={16} className="results-guest-banner__icon" />
            <span>
              Skormu belum tersimpan ke papan peringkat.{" "}
              <Link href="/login">Masuk</Link> atau <Link href="/register">daftar</Link> untuk menyimpan progresmu.
            </span>
          </div>
        )}

        {/* ── B2B Lead Form ── */}
        <section className="results-form-section">
          {formState.submitted ? (
            <div className="results-form__success">
              <div className="results-form__success-icon"><Shield size={28} /></div>
              <h3 className="results-form__success-title">Aplikasi Email Terbuka</h3>
              <p className="results-form__success-text">Kami membuka aplikasi email kamu dengan detail institusi terisi otomatis — silakan kirim untuk menghubungi tim kami.</p>
            </div>
          ) : (
            <>
              <div className="results-form__header">
                <div className="results-form__badge">
                  <Shield size={11} />
                  <span>Untuk Institusi</span>
                </div>
                <h2 className="results-form__title">
                  Tertarik mengamankan siswa di institusi Anda?
                </h2>
                <p className="results-form__offer">
                  Dapatkan Trial Gratis 3 Bulan
                </p>
                <p className="results-form__desc">
                  Hadirkan simulasi keamanan digital ini untuk seluruh siswa di institusi Anda — pantau kemajuan mereka secara terukur.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="results-form">
                <div className="results-form__field">
                  <label className="results-form__label">Nama Institusi</label>
                  <input
                    id="input-institution"
                    type="text"
                    placeholder="Contoh: SMA Negeri 1 Jakarta"
                    className="results-form__input"
                    value={formState.institution}
                    onChange={(e) => setFormState((p) => ({ ...p, institution: e.target.value, error: "" }))}
                  />
                </div>
                <div className="results-form__field">
                  <label className="results-form__label">Email Institusi</label>
                  <input
                    id="input-email"
                    type="email"
                    placeholder="admin@sekolah.sch.id"
                    className="results-form__input"
                    value={formState.email}
                    onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value, error: "" }))}
                  />
                </div>

                {formState.error && (
                  <p className="results-form__error">{formState.error}</p>
                )}

                <button id="btn-submit-pilot" type="submit" className="results-form__submit">
                  Ajukan Pilot Program
                  <ArrowUpRight size={16} />
                </button>
              </form>

              <p className="results-form__privacy">
                Data Anda aman dan tidak akan dibagikan kepada pihak ketiga
              </p>
            </>
          )}
        </section>

      </div>
    </div>
  );
}
