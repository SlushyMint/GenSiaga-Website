"use client";

import { useGame } from "@/context/GameContext";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, Zap, ChevronRight, Shield, Mail, KeyRound, Fingerprint, Trophy, CheckCircle2, Package, Sparkles, ArrowRight, Users } from "lucide-react";
import { getLatestRecommendation, type RecommendationView } from "@/lib/recommendations/actions";
import { listMyCohortMemberships, type MyCohortMembership } from "@/lib/cohorts/actions";
import { listAvailableDifficulties } from "@/lib/scenarios/actions";
import type { DifficultyTier } from "@/lib/scenarios/resolve";
import AppHeader from "@/components/AppHeader";
import AuroraBackground from "@/components/AuroraBackground";
import { Reveal } from "@/components/motion/Reveal";

interface Quest {
  id: "phishing" | "password" | "2fa" | "soceng";
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  description: string;
  xp: number;
  time: string;
  available: boolean;
  tags: string[];
  accent: string;
}

const GAME_KEY_BY_ID: Record<Quest["id"], string> = {
  phishing: "phishing-net",
  password: "password-mix",
  "2fa": "2fa-quest",
  soceng: "soceng-chat",
};

const TIER_LABELS: Record<DifficultyTier, string> = {
  beginner: "Pemula",
  intermediate: "Menengah",
  advanced: "Lanjutan",
};

const QUESTS: Quest[] = [
  {
    id: "phishing",
    icon: <Mail size={22} />,
    title: "Phishing Net",
    subtitle: "Email Scam Detector",
    description: "Identifikasi tanda-tanda email penipuan sebelum kamu jadi korban. Temukan semua red flags yang tersembunyi!",
    xp: 250,
    time: "60 detik",
    available: true,
    tags: ["Email Security", "Social Engineering"],
    accent: "#4ade80",
  },
  {
    id: "password",
    icon: <KeyRound size={22} />,
    title: "Password Mix",
    subtitle: "Password Strength Crafter",
    description: "Racik kata sandi yang kuat dan tahan serangan brute-force. Pelajari formula password yang aman!",
    xp: 350,
    time: "90 detik",
    available: true,
    tags: ["Password Security", "Best Practices"],
    accent: "#a855f7",
  },
  {
    id: "2fa",
    icon: <Fingerprint size={22} />,
    title: "2FA Quest",
    subtitle: "OTP Race Against Time",
    description: "Amankan akunmu dengan Two-Factor Authentication sebelum waktu habis.",
    xp: 400,
    time: "45 detik",
    available: true,
    tags: ["2FA", "Account Security"],
    accent: "#d946ef",
  },
  {
    id: "soceng",
    icon: <Package size={22} />,
    title: "SocEng Chat",
    subtitle: "Scam Simulator",
    description: "Identifikasi manipulasi psikologis via chat. Jangan terkecoh penipu bermodus pengiriman paket!",
    xp: 350,
    time: "90 detik",
    available: true,
    tags: ["Scam", "Social Engineering"],
    accent: "#7c3aed",
  },
];

export default function MissionHub() {
  const { guestName, selectGame, completedQuests } = useGame();
  const [recommendation, setRecommendation] = useState<RecommendationView | null>(null);
  const [myCohorts, setMyCohorts] = useState<MyCohortMembership[]>([]);
  const [availableDifficulties, setAvailableDifficulties] = useState<Record<string, DifficultyTier[]>>({});
  // Only holds a quest's tier once the learner has manually picked one —
  // until then the selector falls back to the engine's recommended tier
  // (computed below), so this never needs syncing via an effect.
  const [tierOverride, setTierOverride] = useState<Partial<Record<Quest["id"], DifficultyTier>>>({});

  const completedCount = completedQuests ? completedQuests.length : 0;
  const progressPct = Math.round((completedCount / QUESTS.length) * 100);

  function tierFor(questId: Quest["id"]): DifficultyTier {
    if (tierOverride[questId]) return tierOverride[questId]!;
    const tiers = availableDifficulties[GAME_KEY_BY_ID[questId]] ?? [];
    const recommended = recommendation?.recommendedDifficulty as DifficultyTier | undefined;
    return recommended && tiers.includes(recommended) ? recommended : "beginner";
  }

  // Personalized recommendation is an account feature — for guests (no
  // competency history yet), this silently returns null and the section
  // just doesn't render, same pattern as the leaderboard's guest handling.
  useEffect(() => {
    let cancelled = false;
    getLatestRecommendation().then((result) => {
      if (!cancelled) setRecommendation(result);
    });
    return () => { cancelled = true; };
  }, []);

  // Persistent "my cohorts" list — previously the only feedback after
  // joining was an ephemeral confirmation on /join-cohort, lost on
  // refresh/navigation. Guests get an empty list, same pattern as above.
  useEffect(() => {
    let cancelled = false;
    listMyCohortMemberships().then((result) => {
      if (!cancelled) setMyCohorts(result);
    });
    return () => { cancelled = true; };
  }, []);

  // Which difficulty tiers actually have published content per game — the
  // tier selector below only ever offers a tier that's really there.
  useEffect(() => {
    let cancelled = false;
    listAvailableDifficulties().then((result) => {
      if (!cancelled) setAvailableDifficulties(result);
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="hub-root">
      <AuroraBackground variant="dual" />
      <AppHeader homeHref="/hub" displayNameOverride={guestName || undefined} />

      <main className="hub-main">
        {/* ── Hero ── */}
        <Reveal>
          <section className="hub-hero">
            <span className="hub-hero__kicker">
              <Shield size={12} />
              Mission Hub
            </span>
            <h1 className="hub-hero__title">
              Pilih <span className="text-gradient">Quest-mu</span>
            </h1>
            <p className="hub-hero__subtitle">
              Setiap quest menguji kemampuan keamanan digital kamu. Selesaikan semua untuk menjadi ahli.
            </p>
            <Link href="/join-cohort" className="hub-hero__join-cohort">
              Punya kode cohort dari dosen/guru? Gabung di sini
              <ArrowRight size={14} />
            </Link>
          </section>
        </Reveal>

        {/* ── My Cohorts (persistent — was only an ephemeral join confirmation before) ── */}
        {myCohorts.length > 0 && (
          <Reveal delay={0.03}>
            <section className="hub-cohorts">
              <span className="hub-cohorts__label">
                <Users size={12} />
                Cohort Kamu
              </span>
              <div className="hub-cohorts__chips">
                {myCohorts.map((c) => (
                  <span key={c.cohortId} className="hub-cohorts__chip">
                    {c.cohortName}
                  </span>
                ))}
              </div>
            </section>
          </Reveal>
        )}

        {/* ── Recommendation (account feature — hidden for guests / no history yet) ── */}
        {recommendation && recommendation.competencyGap !== "none" && (
          <Reveal delay={0.05}>
            <section className="hub-recommendation">
              <div className="hub-recommendation__icon">
                <Sparkles size={18} />
              </div>
              <div className="hub-recommendation__body">
                <p className="hub-recommendation__label">
                  Direkomendasikan untukmu
                  {recommendation.recommendedDifficulty && (
                    <span className="hub-recommendation__tier-tag">
                      Level: {TIER_LABELS[recommendation.recommendedDifficulty as DifficultyTier] ?? recommendation.recommendedDifficulty}
                    </span>
                  )}
                  {recommendation.explanationSource === "ai" && <span className="hub-recommendation__ai-tag">AI</span>}
                </p>
                <p className="hub-recommendation__text">{recommendation.explanation}</p>
              </div>
            </section>
          </Reveal>
        )}
        {recommendation && recommendation.competencyGap === "none" && (
          <Reveal delay={0.05}>
            <section className="hub-recommendation hub-recommendation--mastery">
              <div className="hub-recommendation__icon">
                <Trophy size={18} />
              </div>
              <div className="hub-recommendation__body">
                <p className="hub-recommendation__label">
                  Pencapaian
                  {recommendation.explanationSource === "ai" && <span className="hub-recommendation__ai-tag">AI</span>}
                </p>
                <p className="hub-recommendation__text">{recommendation.explanation}</p>
              </div>
            </section>
          </Reveal>
        )}

        {/* ── Quest Cards ── */}
        <section className="hub-quests">
          {QUESTS.map((quest, idx) => {
            const isCompleted = completedQuests?.includes(quest.id);
            return (
              <div
                key={quest.id}
                id={`quest-card-${quest.id}`}
                className={`hub-card ${quest.available ? "hub-card--active" : "hub-card--locked"} ${isCompleted ? "hub-card--completed" : ""}`}
                style={{ "--card-accent": quest.accent, animationDelay: `${idx * 0.09}s` } as React.CSSProperties}
                onClick={() => quest.available && !isCompleted && selectGame(quest.id, tierFor(quest.id))}
              >
                {isCompleted && (
                  <span className="hub-card__status">
                    <CheckCircle2 size={13} /> Selesai
                  </span>
                )}

                <div className="hub-card__content">
                  <div className="hub-card__top">
                    <div className="hub-card__icon">{quest.icon}</div>
                    <span className="hub-card__index">0{idx + 1}</span>
                  </div>

                  <div className="hub-card__tags">
                    {quest.tags.map((tag) => (
                      <span key={tag} className="hub-card__tag">{tag}</span>
                    ))}
                  </div>

                  <h2 className="hub-card__title">{quest.title}</h2>
                  <p className="hub-card__subtitle">{quest.subtitle}</p>
                  <p className="hub-card__desc">{quest.description}</p>

                  {(availableDifficulties[GAME_KEY_BY_ID[quest.id]]?.length ?? 0) > 1 && (
                    <div className="hub-card__tiers" onClick={(e) => e.stopPropagation()}>
                      {availableDifficulties[GAME_KEY_BY_ID[quest.id]].map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          className={`hub-card__tier-btn ${tierFor(quest.id) === tier ? "hub-card__tier-btn--active" : ""}`}
                          onClick={() => setTierOverride((prev) => ({ ...prev, [quest.id]: tier }))}
                        >
                          {TIER_LABELS[tier]}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="hub-card__footer">
                    <div className="hub-card__meta">
                      <div className="hub-card__meta-item">
                        <Zap size={12} />
                        <span>{TIER_LABELS[tierFor(quest.id)]}</span>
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

                  {quest.available && (
                    <button
                      id={`play-${quest.id}`}
                      className={`hub-card__play ${isCompleted ? "hub-card__play--completed" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isCompleted) selectGame(quest.id, tierFor(quest.id));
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

        {/* ── Progress Panel ── */}
        <Reveal delay={0.05}>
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
                  <div className="hub-progress__bar-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <span className="hub-progress__bar-text">{progressPct}%</span>
              </div>
            </div>
          </section>
        </Reveal>
      </main>
    </div>
  );
}
