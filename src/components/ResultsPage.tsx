"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Trophy, Zap, Target, Award, ChevronRight, ArrowUpRight, Shield, Crown, Medal, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/* ─── Particle Celebration (subtle, matches dark theme) ─── */
function useParticles(canvasRef: React.RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles: {
      x: number; y: number; size: number;
      vx: number; vy: number; alpha: number; color: string; decay: number;
    }[] = [];

    // Subtle green/white particles instead of neon confetti
    const colors = ["#4ade80", "#22c55e", "#86efac", "#ffffff", "#a7f3d0"];
    
    for (let i = 0; i < 80; i++) {
      particles.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * 300,
        y: canvas.height * 0.3,
        size: Math.random() * 3 + 1,
        vx: (Math.random() - 0.5) * 5,
        vy: -Math.random() * 6 - 2,
        alpha: 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        decay: Math.random() * 0.008 + 0.004,
      });
    }

    let raf: number;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.alpha -= p.decay;
        if (p.alpha > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.restore();
        }
      }
      if (alive) raf = requestAnimationFrame(animate);
    };
    animate();
    return () => cancelAnimationFrame(raf);
  }, [canvasRef]);
}



export default function ResultsPage() {
  const { guestName, score, xp, goToHub } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [displayScore, setDisplayScore] = useState(0);
  const [displayXP, setDisplayXP] = useState(0);
  const [xpBarWidth, setXpBarWidth] = useState("0%");
  const [formState, setFormState] = useState({ institution: "", email: "", submitted: false, error: "" });

  useParticles(canvasRef);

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

  // Animate XP bar
  useEffect(() => {
    const timeout = setTimeout(() => setXpBarWidth("72%"), 500);
    return () => clearTimeout(timeout);
  }, []);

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
      {/* Particle canvas */}
      <canvas ref={canvasRef} className="results-canvas" />

      {/* Background */}
      <div className="results-bg">
        <div className="results-bg__glow results-bg__glow--1" />
        <div className="results-bg__glow results-bg__glow--2" />
      </div>

      {/* Header */}
      <header className="results-header">
        <Image src="/logo.png" alt="GenSiaga" width={110} height={34} priority className="results-header__logo" />
        <button onClick={goToHub} id="btn-play-again" className="results-header__btn">
          Main Lagi
          <ChevronRight size={15} />
        </button>
      </header>

      <div className="results-content">
        
        {/* ── Hero ── */}
        <section className="results-hero">
          <div className="results-hero__badge">
            <Shield size={12} />
            <span>Quest Selesai</span>
          </div>
          <h1 className="results-hero__title">
            Luar biasa, <span className="results-hero__name">{guestName}</span>!
          </h1>
          <p className="results-hero__subtitle">
            Kamu berhasil mengidentifikasi semua red flags dan mengalahkan email phisher.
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
            <div className="results-card__xp-bar">
              <div className="results-card__xp-fill" style={{ width: xpBarWidth }} />
            </div>
            <div className="results-card__xp-levels">
              <span>Level 2</span>
              <span>Level 3</span>
            </div>
          </div>

          <div className="results-card results-card--badge">
            <div className="results-card__badge-icon">
              <Award size={28} />
            </div>
            <div className="results-card__badge-name">Phish Hunter</div>
            <div className="results-card__label">Badge Diperoleh</div>
            <div className="results-card__badge-tag">Eksklusif</div>
          </div>
        </section>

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
              <h3 className="results-form__success-title">Permintaan Terkirim!</h3>
              <p className="results-form__success-text">Tim kami akan segera menghubungi institusi Anda untuk jadwal demo eksklusif.</p>
              <div className="results-form__success-badge">Pilot Program Dijadwalkan</div>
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
                  Bergabunglah dengan 50+ institusi pendidikan yang sudah mempercayakan keamanan digital siswanya kepada GenSiaga.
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
