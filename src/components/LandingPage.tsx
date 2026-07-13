"use client";

import { useGame } from "@/context/GameContext";
import Image from "next/image";
import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Lock, ArrowUpRight, Clock, Zap, ChevronRight, Trophy, Crown, Medal, X, RefreshCw, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
}

export default function LandingPage() {
  const { startAsGuest } = useGame();
  const [pressStart, setPressStart] = useState(false);
  const [playerName, setPlayerName] = useState("");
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
      // Just visually highlight or simple alert, or we can just proceed with guest if we want.
      // But user requested to enter name, so let's enforce it simply:
      alert("Harap masukkan nama Anda untuk berpartisipasi di Papan Peringkat!");
      return;
    }
    setPressStart(true);
    setTimeout(() => startAsGuest(playerName), 600);
  };

  const QUESTS = [
    {
      id: "phishing", label: "Phishing Net",
      desc: "Identifikasi email palsu yang bersembunyi di balik lanskap ancaman siber yang terus berkembang.",
      diff: "Pemula", xp: 250, time: "60 detik", available: true,
    },
    {
      id: "password", label: "Password Mix",
      desc: "Tantangan interaktif membuat password kuat yang disesuaikan dengan kebutuhan pertahanan akun.",
      diff: "Menengah", xp: 350, time: "90 detik", available: true,
    },
    {
      id: "2fa", label: "2FA Quest",
      desc: "Pelajari implementasi OTP dan pastikan akses digital kamu tetap terlindungi dengan aman.",
      diff: "Menengah", xp: 400, time: "45 detik", available: true,
    },
    {
      id: "soceng", label: "SocEng Chat",
      desc: "Identifikasi manipulasi psikologis lewat simulasi chat. Waspada modus penipu mengirim APK berkedok resi paket!",
      diff: "Menengah", xp: 350, time: "90 detik", available: true,
    },
  ];

  return (
    <div className="landing-root">
      
      {/* ── Ambient Background ── */}
      <div className="landing-bg">
        <div className="landing-bg__glow landing-bg__glow--top" />
        <div className="landing-bg__glow landing-bg__glow--bottom" />
        <div className="landing-bg__line landing-bg__line--1" />
        <div className="landing-bg__line landing-bg__line--2" />
      </div>

      {/* ── Header ── */}
      <header className="landing-header">
        <Image src="/logo.png" alt="GenSiaga" width={120} height={36} priority className="landing-header__logo" />
        
        <div className="landing-header__user">
          <User size={14} color="#4ade80" strokeWidth={2.5} />
          <span className="landing-header__user-label">Guest User</span>
          <div className="landing-header__user-avatar">
            <ArrowUpRight size={14} strokeWidth={2.5} />
          </div>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-hero__content">
            <h1 className="landing-hero__title">
              <span className="landing-hero__title-line">
                Level up
                <span className="landing-hero__dots" aria-hidden="true">
                  <span className="dot dot--bright" />
                  <span className="dot dot--glow" />
                  <span className="dot dot--dim" />
                  <span className="dot dot--faint" />
                  <span className="dot dot--bright" />
                  <span className="dot dot--hidden" />
                </span>
                keamanan
              </span>
              <span className="landing-hero__title-line">digitalmu</span>
            </h1>

            <p className="landing-hero__subtitle">
              Di GenSiaga, misi interaktif kami dibentuk berdasarkan teknik serangan nyata 
              untuk membangun insting cyber-defense kamu.
            </p>

            <div className="mt-8 mb-4">
              <input 
                type="text" 
                placeholder="Masukkan Nama/Username Anda" 
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleStart()}
                className="input-neon text-center text-lg max-w-xs mx-auto"
                maxLength={20}
              />
            </div>

            <button onClick={handleStart} className="landing-hero__cta" style={{ marginTop: '0.5rem' }}>
              {pressStart ? "Memuat..." : "Mulai Quest"}
              <ChevronRight size={18} className="landing-hero__cta-icon" />
            </button>
          </div>
        </section>

        {/* ── Quest Cards ── */}
        <section className="landing-quests">
          <div className="landing-quests__grid">
            {QUESTS.map((q, idx) => (
              <div 
                key={q.id} 
                onClick={() => q.available && handleStart()}
                className={`quest-card ${q.available ? "quest-card--active" : "quest-card--locked"}`}
              >
                <div className="quest-card__index">0{idx + 1}</div>
                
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
                </div>

                {q.available && (
                  <div className="quest-card__action">
                    <span>Mulai</span>
                    <ChevronRight size={14} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ── Fixed Bottom Nav Pill ── */}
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
            {/* Header */}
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

            {/* Body */}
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

            {/* Footer */}
            <p className="lb-modal__footer">Skor diperbarui secara real-time setiap quest selesai</p>
          </div>
        </div>,
        document.body
      )}
      
    </div>
  );
}
