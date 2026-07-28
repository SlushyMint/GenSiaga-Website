"use client";

import { useGame } from "@/context/GameContext";
import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Lock, Clock, Zap, ChevronRight, Trophy, Crown, Medal, X, RefreshCw, ShieldCheck, Boxes, Radio } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import AuroraBackground from "@/components/AuroraBackground";
import { Reveal } from "@/components/motion/Reveal";

interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
}

const QUESTS = [
  {
    id: "phishing", label: "Phishing Net", tag: "Email Scam Detector",
    desc: "Identifikasi email palsu yang bersembunyi di balik lanskap ancaman siber yang terus berkembang.",
    diff: "Pemula", xp: 250, time: "60 detik", available: true, accent: "#4ade80",
  },
  {
    id: "password", label: "Password Mix", tag: "Strength Crafter",
    desc: "Tantangan interaktif membuat password kuat yang disesuaikan dengan kebutuhan pertahanan akun.",
    diff: "Menengah", xp: 350, time: "90 detik", available: true, accent: "#a855f7",
  },
  {
    id: "2fa", label: "2FA Quest", tag: "OTP Race",
    desc: "Pelajari implementasi OTP dan pastikan akses digital kamu tetap terlindungi dengan aman.",
    diff: "Menengah", xp: 400, time: "45 detik", available: true, accent: "#d946ef",
  },
  {
    id: "soceng", label: "SocEng Chat", tag: "Scam Simulator",
    desc: "Identifikasi manipulasi psikologis lewat simulasi chat. Waspada modus penipu mengirim APK berkedok resi paket!",
    diff: "Menengah", xp: 350, time: "90 detik", available: true, accent: "#7c3aed",
  },
];

export default function LandingPage() {
  const { startAsGuest } = useGame();
  const [pressStart, setPressStart] = useState(false);
  const [playerName, setPlayerName] = useState("");
  const [nameError, setNameError] = useState("");
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState("");

  const fetchLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError("");
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("leaderboard")
        .select("name, score")
        .order("score", { ascending: false })
        .limit(20);
      if (error) throw error;
      setLeaderboard((data ?? []).map((p, i) => ({ ...p, rank: i + 1 })));
    } catch {
      setLbError("Gagal memuat data. Coba lagi.");
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    if (showLeaderboard) fetchLeaderboard();
  }, [showLeaderboard, fetchLeaderboard]);

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown size={16} className="lb-modal__rank-icon lb-modal__rank-icon--gold" />;
    if (rank === 2) return <Medal size={16} className="lb-modal__rank-icon lb-modal__rank-icon--silver" />;
    if (rank === 3) return <Medal size={16} className="lb-modal__rank-icon lb-modal__rank-icon--bronze" />;
    return <span className="lb-modal__rank-num">#{rank}</span>;
  };

  const handleStart = () => {
    if (!playerName.trim()) {
      setNameError("Harap masukkan nama Anda untuk berpartisipasi di Papan Peringkat!");
      return;
    }
    setNameError("");
    setPressStart(true);
    setTimeout(() => startAsGuest(playerName), 600);
  };

  return (
    <div className="landing-root">
      <AuroraBackground variant="dual" />
      <AppHeader homeHref="/" variant="overlay" />

      <main className="landing-main">
        {/* ── Hero (asymmetric: content + signature orb) ── */}
        <section className="landing-hero">
          <Reveal className="landing-hero__content">
            <span className="landing-hero__kicker">
              <span className="landing-hero__kicker-dot" />
              Simulasi Keamanan Digital
            </span>

            <h1 className="landing-hero__title">
              Level up{" "}
              <span className="landing-hero__title-grad">keamanan digitalmu</span>
            </h1>

            <p className="landing-hero__subtitle">
              Di GenSiaga, misi interaktif kami dibentuk berdasarkan teknik serangan nyata
              untuk membangun insting cyber-defense kamu.
            </p>

            <div className="landing-hero__start">
              <input
                type="text"
                placeholder="Masukkan Nama/Username Anda"
                value={playerName}
                onChange={(e) => { setPlayerName(e.target.value); setNameError(""); }}
                onKeyDown={(e) => e.key === "Enter" && handleStart()}
                className="field-input landing-hero__name"
                maxLength={20}
                aria-label="Nama atau username"
              />
              <button onClick={handleStart} className="btn-gradient landing-hero__cta">
                {pressStart ? "Memuat..." : "Mulai Quest"}
                <ChevronRight size={18} className="landing-hero__cta-icon" />
              </button>
            </div>
            {nameError && (
              <p role="alert" className="auth-error landing-hero__name-error">{nameError}</p>
            )}

            <div className="landing-hero__stats">
              <span className="landing-hero__stat"><Boxes size={14} /> 4 Skenario Nyata</span>
              <span className="landing-hero__stat"><Radio size={14} /> Papan Peringkat Live</span>
              <span className="landing-hero__stat"><Zap size={14} /> Tanpa Perlu Daftar</span>
            </div>
          </Reveal>

          <Reveal className="landing-hero__visual" delay={0.15}>
            <div className="orb" aria-hidden="true">
              <div className="orb__glow" />
              <div className="orb__ring orb__ring--outer">
                <span className="orb__node orb__node--a" />
                <span className="orb__node orb__node--b" />
              </div>
              <div className="orb__ring orb__ring--inner">
                <span className="orb__node orb__node--c" />
              </div>
              <div className="orb__core">
                <ShieldCheck size={44} strokeWidth={1.75} />
              </div>
            </div>
          </Reveal>
        </section>

        {/* ── Quest Bento ── */}
        <section className="landing-quests">
          <Reveal className="landing-quests__head">
            <span className="section-kicker">Empat Misi</span>
            <h2 className="section-title">Latih instingmu di skenario nyata</h2>
          </Reveal>

          <div className="landing-quests__grid">
            {QUESTS.map((q, idx) => (
              <div
                key={q.id}
                role="button"
                tabIndex={q.available ? 0 : -1}
                aria-label={`Mainkan ${q.label}`}
                onClick={() => q.available && handleStart()}
                onKeyDown={(e) => {
                  if (q.available && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleStart();
                  }
                }}
                className={`quest-card ${q.available ? "quest-card--active" : "quest-card--locked"} ${idx === 0 ? "quest-card--feature" : ""}`}
                style={{ "--card-accent": q.accent, animationDelay: `${idx * 0.08}s` } as React.CSSProperties}
              >
                <div className="quest-card__top">
                  <span className="quest-card__index">0{idx + 1}</span>
                  <span className="quest-card__badge">{q.tag}</span>
                </div>

                <h3 className="quest-card__title">
                  {q.label}
                  {!q.available && <Lock size={14} className="quest-card__lock" />}
                </h3>

                <p className="quest-card__desc">{q.desc}</p>

                <div className="quest-card__meta">
                  <div className="quest-card__meta-item">
                    <Clock size={12} />
                    <span>{q.time}</span>
                  </div>
                  <div className="quest-card__meta-item quest-card__meta-item--xp">
                    <Zap size={12} />
                    <span>{q.xp} XP</span>
                  </div>
                  {q.available && (
                    <span className="quest-card__action">
                      Mulai <ChevronRight size={14} />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ── Floating Dock Nav ── */}
      <nav className="landing-nav">
        <div className="landing-nav__pill">
          <button className="landing-nav__btn landing-nav__btn--active">Home</button>
          <div className="landing-nav__divider" />
          <button
            id="btn-open-leaderboard"
            className="landing-nav__btn"
            onClick={() => setShowLeaderboard(true)}
          >
            Leaderboard
          </button>
          <div className="landing-nav__divider" />
          <button
            onClick={handleStart}
            className="landing-nav__btn landing-nav__btn--primary"
          >
            {pressStart ? "Memuat..." : "Mulai Quest"}
            <span className="landing-nav__btn-arrow">↓</span>
          </button>
        </div>
      </nav>

      {/* ── Leaderboard Modal (Portal → renders to document.body) ── */}
      {showLeaderboard && typeof document !== "undefined" && createPortal(
        <div className="lb-modal__overlay" onClick={() => setShowLeaderboard(false)}>
          <div className="lb-modal" onClick={(e) => e.stopPropagation()}>
            <div className="lb-modal__header">
              <div className="lb-modal__header-left">
                <Trophy size={18} className="lb-modal__trophy" />
                <h2 className="lb-modal__title">Papan Peringkat</h2>
                <span className="lb-modal__live-badge">Live</span>
              </div>
              <div className="lb-modal__header-right">
                <button
                  id="btn-refresh-leaderboard"
                  className="lb-modal__icon-btn"
                  onClick={fetchLeaderboard}
                  disabled={lbLoading}
                  title="Refresh"
                >
                  <RefreshCw size={15} className={lbLoading ? "lb-modal__spin" : ""} />
                </button>
                <button
                  id="btn-close-leaderboard"
                  className="lb-modal__icon-btn"
                  onClick={() => setShowLeaderboard(false)}
                  title="Tutup"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="lb-modal__body">
              {lbLoading && (
                <div className="lb-modal__state">
                  <div className="lb-modal__spinner" />
                  <p>Memuat data...</p>
                </div>
              )}
              {lbError && !lbLoading && (
                <div className="lb-modal__state lb-modal__state--error">
                  <p>{lbError}</p>
                  <button className="lb-modal__retry" onClick={fetchLeaderboard}>Coba Lagi</button>
                </div>
              )}
              {!lbLoading && !lbError && leaderboard.length === 0 && (
                <div className="lb-modal__state">
                  <p>Belum ada pemain. Jadilah yang pertama! 🏆</p>
                </div>
              )}
              {!lbLoading && !lbError && leaderboard.length > 0 && (
                <ul className="lb-modal__list">
                  {leaderboard.map((entry) => (
                    <li
                      key={entry.name}
                      className={`lb-modal__row${entry.rank <= 3 ? ` lb-modal__row--top${entry.rank}` : ""}`}
                    >
                      <div className="lb-modal__rank">{getRankIcon(entry.rank)}</div>
                      <div className="lb-modal__name">{entry.name}</div>
                      <div className="lb-modal__score">{entry.score.toLocaleString()}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p className="lb-modal__footer">Skor diperbarui secara real-time setiap quest selesai</p>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
