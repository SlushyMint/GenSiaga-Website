"use client";

import { useGame } from "@/context/GameContext";
import Image from "next/image";
import { useState } from "react";
import { Lock, Clock, Zap, ChevronRight, Shield, Mail, KeyRound, Fingerprint, Trophy, ArrowUpRight, CheckCircle2, User, Package } from "lucide-react";

interface Quest {
  id: "phishing" | "password" | "2fa" | "soceng";
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  description: string;
  difficulty: string;
  xp: number;
  time: string;
  available: boolean;
  tags: string[];
}

const QUESTS: Quest[] = [
  {
    id: "phishing",
    icon: <Mail size={22} />,
    title: "Phishing Net",
    subtitle: "Email Scam Detector",
    description: "Identifikasi tanda-tanda email penipuan sebelum kamu jadi korban. Temukan semua red flags yang tersembunyi!",
    difficulty: "Pemula",
    xp: 250,
    time: "60 detik",
    available: true,
    tags: ["Email Security", "Social Engineering"],
  },
  {
    id: "password",
    icon: <KeyRound size={22} />,
    title: "Password Mix",
    subtitle: "Password Strength Crafter",
    description: "Racik kata sandi yang kuat dan tahan serangan brute-force. Pelajari formula password yang aman!",
    difficulty: "Menengah",
    xp: 350,
    time: "90 detik",
    available: true,
    tags: ["Password Security", "Best Practices"],
  },
  {
    id: "2fa",
    icon: <Fingerprint size={22} />,
    title: "2FA Quest",
    subtitle: "OTP Race Against Time",
    description: "Amankan akunmu dengan Two-Factor Authentication sebelum waktu habis.",
    difficulty: "Menengah",
    xp: 400,
    time: "45 detik",
    available: true,
    tags: ["2FA", "Account Security"],
  },
  {
    id: "soceng",
    icon: <Package size={22} />,
    title: "SocEng Chat",
    subtitle: "Scam Simulator",
    description: "Identifikasi manipulasi psikologis via chat. Jangan terkecoh penipu bermodus pengiriman paket!",
    difficulty: "Menengah",
    xp: 350,
    time: "90 detik",
    available: true,
    tags: ["Scam", "Social Engineering"],
  },
];

export default function MissionHub() {
  const { guestName, selectGame, completedQuests } = useGame();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const completedCount = completedQuests ? completedQuests.length : 0;

  return (
    <div className="hub-root">

      {/* ── Ambient Background ── */}
      <div className="hub-bg">
        <div className="hub-bg__glow hub-bg__glow--1" />
        <div className="hub-bg__glow hub-bg__glow--2" />
        <div className="hub-bg__line hub-bg__line--1" />
      </div>

      {/* ── Header ── */}
      <header className="hub-header">
        <Image src="/logo.png" alt="GenSiaga" width={120} height={36} priority className="hub-header__logo" />

        <div className="hub-header__user">
          <User size={14} color="#4ade80" strokeWidth={2.5} />
          <span className="hub-header__user-label">{guestName}</span>
          <div className="hub-header__user-avatar">
            <ArrowUpRight size={14} strokeWidth={2.5} />
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="hub-main">

        {/* ── Hero ── */}
        <section className="hub-hero">
          <div className="hub-hero__badge">
            <Shield size={12} />
            <span>Mission Hub</span>
          </div>
          <h1 className="hub-hero__title">
            Pilih Quest-mu
          </h1>
          <p className="hub-hero__subtitle">
            Setiap quest menguji kemampuan keamanan digital kamu. Selesaikan semua untuk menjadi ahli.
          </p>
        </section>

        {/* ── Quest Cards ── */}
        <section className="hub-quests">
          {QUESTS.map((quest, idx) => {
            const isCompleted = completedQuests?.includes(quest.id);
            return (
              <div
                key={quest.id}
                id={`quest-card-${quest.id}`}
                className={`hub-card ${quest.available ? "hub-card--active" : "hub-card--locked"} ${hoveredId === quest.id ? "hub-card--hovered" : ""}`}
                style={{ animationDelay: `${idx * 0.1}s` }}
                onMouseEnter={() => setHoveredId(quest.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => quest.available && !isCompleted && selectGame(quest.id)}
              >
                {/* Locked Overlay */}
                {!quest.available && (
                  <div className="hub-card__overlay">
                    <Lock size={20} />
                    <span>Segera Hadir</span>
                  </div>
                )}

                {/* Card Content */}
                <div className="hub-card__content">
                  {/* Icon + Index */}
                  <div className="hub-card__top">
                    <div className="hub-card__icon">
                      {quest.icon}
                    </div>
                    <span className="hub-card__index">0{idx + 1}</span>
                  </div>

                  {/* Tags */}
                  <div className="hub-card__tags">
                    {quest.tags.map((tag) => (
                      <span key={tag} className="hub-card__tag">{tag}</span>
                    ))}
                  </div>

                  {/* Title & Description */}
                  <h2 className="hub-card__title">{quest.title}</h2>
                  <p className="hub-card__subtitle">{quest.subtitle}</p>
                  <p className="hub-card__desc">{quest.description}</p>

                  {/* Footer */}
                  <div className="hub-card__footer">
                    <div className="hub-card__meta">
                      <div className="hub-card__meta-item">
                        <Zap size={12} />
                        <span>{quest.difficulty}</span>
                      </div>
                      <div className="hub-card__meta-item">
                        <Clock size={12} />
                        <span>{quest.time}</span>
                      </div>
                    </div>
                    <div className="hub-card__xp">
                      <Zap size={13} />
                      <span>{quest.xp} XP</span>
                    </div>
                  </div>

                  {/* Play Button */}
                  {quest.available && (
                    <button
                      id={`play-${quest.id}`}
                      className={`hub-card__play ${isCompleted ? "hub-card__play--completed" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isCompleted) selectGame(quest.id);
                      }}
                    >
                      {isCompleted ? (
                        <>
                          <CheckCircle2 size={16} />
                          <span>Completed</span>
                        </>
                      ) : (
                        <>
                          <span>Mainkan Sekarang</span>
                          <ChevronRight size={16} />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* ── Progress Bar ── */}
        <section className="hub-progress">
          <div className="hub-progress__inner">
            <div className="hub-progress__icon">
              <Trophy size={18} />
            </div>
            <div className="hub-progress__info">
              <p className="hub-progress__label">Progress Kamu</p>
              <p className="hub-progress__detail">
                {completedCount}/{QUESTS.length} Quest Selesai — Selesaikan semua untuk unlock badge eksklusif
              </p>
            </div>
            <div className="hub-progress__bar-wrapper">
              <div className="hub-progress__bar">
                <div
                  className="hub-progress__bar-fill"
                  style={{ width: `${(completedCount / QUESTS.length) * 100}%` }}
                />
              </div>
              <span className="hub-progress__bar-text">{Math.round((completedCount / QUESTS.length) * 100)}%</span>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
