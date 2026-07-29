"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import { submitPasswordMixAttempt } from "@/lib/attempts/actions";
import { scorePasswordMixAttempt, evaluatePasswordCheck } from "@/lib/scoring/passwordMix";
import type { PasswordMixScenarioContent } from "@/lib/scoring/types";
import { loadScenarioForGame } from "@/lib/scenarios/load";
import type { DifficultyTier } from "@/lib/scenarios/resolve";
import { useAnnouncer } from "@/lib/a11y/useAnnouncer";
import { useSfx } from "@/lib/audio/useSfx";
import MuteToggle from "./MuteToggle";
import DangerVignette from "./DangerVignette";
import {
  ArrowLeft, Clock, Zap, Shield, ShieldCheck, ShieldAlert, ShieldX,
  Eye, EyeOff, RefreshCw, CheckCircle2, XCircle, AlertTriangle,
  Lock, Info, KeyRound
} from "lucide-react";

const GAME_KEY = "password-mix";

/* ─── Crack Time Estimator (cosmetic only — not scored, stays local) ─── */
function estimateCrackTime(pw: string): { time: string; level: number } {
  if (pw.length === 0) return { time: "—", level: 0 };
  let poolSize = 0;
  if (/[a-z]/.test(pw)) poolSize += 26;
  if (/[A-Z]/.test(pw)) poolSize += 26;
  if (/[0-9]/.test(pw)) poolSize += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) poolSize += 33;
  const combinations = Math.pow(poolSize, pw.length);
  const guessesPerSec = 1e10; // 10 billion guesses/sec (modern GPU)
  const seconds = combinations / guessesPerSec;
  if (seconds < 1) return { time: "Instan ⚡", level: 0 };
  if (seconds < 60) return { time: `${Math.ceil(seconds)} detik`, level: 1 };
  if (seconds < 3600) return { time: `${Math.ceil(seconds / 60)} menit`, level: 1 };
  if (seconds < 86400) return { time: `${Math.ceil(seconds / 3600)} jam`, level: 2 };
  if (seconds < 86400 * 365) return { time: `${Math.ceil(seconds / 86400)} hari`, level: 2 };
  if (seconds < 86400 * 365 * 100) return { time: `${Math.ceil(seconds / (86400 * 365))} tahun`, level: 3 };
  if (seconds < 86400 * 365 * 1e6) return { time: `${Math.ceil(seconds / (86400 * 365 * 1000))}K tahun`, level: 4 };
  return { time: "Jutaan tahun 🔒", level: 5 };
}

export default function PasswordGame({ difficulty }: { difficulty: DifficultyTier }) {
  const { completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [currentRound, setCurrentRound] = useState(0);
  const [completedPasswords, setCompletedPasswords] = useState<string[]>([]);
  const [showTip, setShowTip] = useState<string | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const strengthAnnounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { politeRef, assertiveRef, announce } = useAnnouncer();
  const { play, muted, toggleMuted } = useSfx();

  // ── Scenario content: fetched from the versioned `scenarios` table
  // instead of hardcoded CHECKS/CHALLENGES arrays. A game can now have
  // several interchangeable variants/tiers — see lib/scenarios/resolve.ts.
  const [scenario, setScenario] = useState<{ id: string; version: number; content: PasswordMixScenarioContent } | null>(null);
  const [loadingScenario, setLoadingScenario] = useState(true);
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [saveError, setSaveError] = useState(false);

  const startTimeRef = useRef<number>(Date.now());
  const hasSubmittedRef = useRef(false);
  const [clientToken] = useState<string>(() => crypto.randomUUID());

  useEffect(() => {
    let cancelled = false;

    async function loadScenario() {
      setLoadingScenario(true);
      setScenarioError(null);
      const loaded = await loadScenarioForGame<PasswordMixScenarioContent>(GAME_KEY, difficulty);

      if (cancelled) return;

      if (!loaded) {
        setScenarioError("Gagal memuat skenario. Coba lagi.");
        setLoadingScenario(false);
        return;
      }

      setScenario({ id: loaded.id, version: loaded.version, content: loaded.content });
      startTimeRef.current = Date.now();
      setLoadingScenario(false);
    }

    loadScenario();
    return () => { cancelled = true; };
  }, [retryKey, difficulty]);

  const checks = scenario?.content.checks ?? [];
  const rounds = scenario?.content.rounds ?? [];
  const challenge = rounds[currentRound];

  const passedChecks = checks.filter((c) => evaluatePasswordCheck(c.rule, password));
  const currentScore = passedChecks.reduce((sum, c) => sum + c.points, 0);
  const maxScore = checks.reduce((sum, c) => sum + c.points, 0);
  const strengthPercent = maxScore > 0 ? Math.min(100, Math.round((currentScore / maxScore) * 100)) : 0;
  const crackTime = estimateCrackTime(password);

  const getStrengthLabel = () => {
    if (strengthPercent === 0) return { label: "Masukkan Password", color: "#52525b", icon: Lock };
    if (strengthPercent < 30) return { label: "Sangat Lemah", color: "#ef4444", icon: ShieldX };
    if (strengthPercent < 50) return { label: "Lemah", color: "#f97316", icon: ShieldAlert };
    if (strengthPercent < 75) return { label: "Cukup Kuat", color: "#eab308", icon: Shield };
    if (strengthPercent < 90) return { label: "Kuat", color: "#22c55e", icon: ShieldCheck };
    return { label: "Sangat Kuat!", color: "#4ade80", icon: ShieldCheck };
  };

  const strength = getStrengthLabel();

  // Debounced polite strength announcement — per-keystroke would be
  // unusably noisy for screen reader users, so only announce after a
  // short pause in typing.
  useEffect(() => {
    if (strengthAnnounceRef.current) clearTimeout(strengthAnnounceRef.current);
    if (password.length === 0) return;
    strengthAnnounceRef.current = setTimeout(() => {
      announce(`Kekuatan sandi: ${strength.label}, ${strengthPercent}%`, "polite");
    }, 700);
    return () => {
      if (strengthAnnounceRef.current) clearTimeout(strengthAnnounceRef.current);
    };
  }, [password, strength.label, strengthPercent, announce]);

  // Scores authoritatively server-side and persists the attempt (if logged
  // in). Falls back to the same deterministic pure function client-side if
  // the network/save fails, so the learner always gets a result.
  const submitResult = useCallback(
    async (finalRoundPasswords: string[]) => {
      if (!scenario || hasSubmittedRef.current) return null;
      hasSubmittedRef.current = true;

      const payload = {
        clientToken,
        scenarioId: scenario.id,
        roundPasswords: finalRoundPasswords,
        responseTimeMs: Date.now() - startTimeRef.current,
      };

      try {
        const result = await submitPasswordMixAttempt(payload);
        return result.score;
      } catch {
        setSaveError(true);
        return scorePasswordMixAttempt(scenario.content, payload);
      }
    },
    [scenario, clientToken]
  );

  const finalize = useCallback(
    async (passwordsSoFar: string[]) => {
      if (timerRef.current) clearInterval(timerRef.current);
      const roundCount = scenario?.content.rounds.length ?? passwordsSoFar.length;
      const padded = Array.from({ length: roundCount }, (_, i) => passwordsSoFar[i] ?? "");
      const breakdown = await submitResult(padded);
      completeGame(breakdown?.totalPoints ?? totalScore, breakdown?.xp ?? 0);
    },
    [submitResult, scenario, completeGame, totalScore]
  );

  // Timer
  useEffect(() => {
    if (loadingScenario || scenarioError) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { clearInterval(timerRef.current!); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [setTimeLeft, loadingScenario, scenarioError]);

  // Time up → submit what we have (current round's in-progress password included)
  useEffect(() => {
    if (timeLeft <= 0 && !hasSubmittedRef.current && scenario) {
      play("lose");
      void finalize([...completedPasswords, password]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, scenario]);

  const handleSubmitRound = () => {
    if (!challenge || currentScore < challenge.minScore) return;

    const newCompleted = [...completedPasswords, password];
    setCompletedPasswords(newCompleted);
    setTotalScore((prev) => prev + currentScore);

    if (currentRound < rounds.length - 1) {
      play("correct");
      const nextRound = rounds[currentRound + 1];
      setCurrentRound(currentRound + 1);
      setPassword("");
      setShowTip(null);
      if (nextRound) {
        announce(`Round ${currentRound + 2} dari ${rounds.length}: mengamankan ${nextRound.account}`, "assertive");
      }
    } else {
      play("win");
      void finalize(newCompleted);
    }
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 45 ? "#4ade80" : timeLeft > 20 ? "#eab308" : "#ef4444";
  // Same threshold in all four games so "danger" reads consistently.
  const isCritical = timeLeft <= 10 && timeLeft > 0;

  if (loadingScenario) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black/95 p-6 text-center gap-4">
        <RefreshCw size={32} className="text-emerald-400 animate-spin" />
        <p className="text-zinc-400 text-sm">Memuat skenario...</p>
      </div>
    );
  }

  if (scenarioError || !challenge) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black/95 p-6 text-center gap-4">
        <AlertTriangle size={32} className="text-red-400" />
        <p className="text-red-300 text-sm">{scenarioError ?? "Skenario tidak tersedia."}</p>
        <button
          onClick={() => setRetryKey((k) => k + 1)}
          className="px-5 py-2.5 rounded-full border border-zinc-700 text-zinc-300 hover:border-zinc-500 transition-colors text-sm"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  // Renders the realistic UI simulator for the left side
  const renderMockupUI = () => {
    // ── Instagram Mockup (Round 1) ──
    if (currentRound === 0) {
      return (
        <div className="pw-mockup__wrapper pw-mockup--ig">
          <div className="pw-hardware">
            <div className="pw-hardware__volume pw-hardware__volume--up"></div>
            <div className="pw-hardware__volume pw-hardware__volume--down"></div>
            <div className="pw-hardware__power"></div>

            <div className="pw-mockup-phone">
              <div className="pw-hardware__notch">
                <div className="pw-hardware__camera"></div>
              </div>
              <div className="pw-hardware__statusbar">
                <span className="pw-hardware__time">09:41</span>
                <div className="pw-hardware__status-icons">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z"/></svg>
                  <span className="pw-hardware__battery-icon"></span>
                </div>
              </div>

              {/* Nav */}
              <div className="pw-mockup-ig__nav">
                <ArrowLeft size={20} />
              </div>

              {/* Header */}
              <div className="pw-mockup-ig__header">
                <div className="pw-mockup-ig__logo">Instagram</div>
                <p className="pw-mockup-ig__subtitle">Buat kata sandi</p>
                <p className="pw-mockup-ig__text">Kami sangat menyarankan Anda membuat kata sandi dengan minimal 6 karakter. Kata sandi ini setidaknya harus memiliki unsur angka, huruf dan tanda baca (seperti ! dan &).</p>
              </div>

              {/* Input */}
              <div className="pw-mockup-ig__form">
                <div className="pw-mockup-ig__input-wrapper">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Kata Sandi"
                    className="pw-mockup-ig__input"
                    autoFocus
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="pw-mockup-ig__toggle">
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <label className="pw-mockup-ig__checkbox">
                  <input type="checkbox" checked={showPassword} onChange={() => setShowPassword(!showPassword)} />
                  <span>Simpan sandi</span>
                </label>

                <button
                  onClick={handleSubmitRound}
                  disabled={currentScore < challenge.minScore}
                  className={`pw-mockup-ig__btn ${password.length > 0 ? "pw-mockup-ig__btn--active" : ""} ${currentScore >= challenge.minScore ? "pw-mockup-ig__btn--ready" : ""}`}
                >
                  Selanjutnya
                </button>

                {currentScore < challenge.minScore && password.length > 0 && (
                  <p className="pw-mockup__error">
                    Keamanan sandi belum memenuhi syarat minimum ({currentScore}/{challenge.minScore}). Perkuat lagi!
                  </p>
                )}
              </div>

              <div className="pw-mockup-ig__footer">
                <p>from</p>
                <div className="pw-mockup-ig__meta-logo">Meta</div>
              </div>

              <div className="pw-hardware__home-indicator"></div>
            </div>
          </div>
        </div>
      );
    }

    // ── Google/Gmail Mockup Desktop Window (Round 2) ──
    if (currentRound === 1) {
      return (
        <div className="pw-mockup__wrapper pw-mockup--google">
          <div className="pw-mockup-desktop">
            <div className="pw-mockup-desktop__header">
              <div className="pw-mockup-desktop__dots">
                <span></span><span></span><span></span>
              </div>
              <div className="pw-mockup-desktop__url-bar">
                <Lock size={12} className="pw-mockup-desktop__lock" /> accounts.google.com/signup
              </div>
            </div>

            <div className="pw-mockup-google">
              <div className="pw-mockup-google__logo">
                <span style={{color: '#4285f4'}}>G</span>
                <span style={{color: '#ea4335'}}>o</span>
                <span style={{color: '#fbbc05'}}>o</span>
                <span style={{color: '#4285f4'}}>g</span>
                <span style={{color: '#34a853'}}>l</span>
                <span style={{color: '#ea4335'}}>e</span>
              </div>
              <h2 className="pw-mockup-google__title">Buat sandi yang rumit</h2>
              <p className="pw-mockup-google__subtitle">
                Buat sandi rumit dengan campuran huruf, angka, dan simbol untuk melindungi perangkat dan akun Anda.
              </p>

              <div className="pw-mockup-google__form">
                <div className="pw-mockup-google__input-group">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pw-mockup-google__input"
                    placeholder=" "
                    autoFocus
                  />
                  <label className="pw-mockup-google__label">Sandi</label>
                </div>

                <div className="pw-mockup-google__features">
                  <label className="pw-mockup-google__checkbox">
                    <input type="checkbox" checked={showPassword} onChange={() => setShowPassword(!showPassword)} />
                    <span>Tampilkan sandi</span>
                  </label>
                </div>

                <div className="pw-mockup-google__actions">
                  <button
                    onClick={handleSubmitRound}
                    disabled={currentScore < challenge.minScore}
                    className={`pw-mockup-google__btn ${currentScore >= challenge.minScore ? "pw-mockup-google__btn--ready" : ""}`}
                  >
                    Berikutnya
                  </button>
                </div>

                {currentScore < challenge.minScore && password.length > 0 && (
                  <p className="pw-mockup__error pw-mockup__error--google">
                    <AlertTriangle size={14} /> Sandi tidak memenuhi kriteria minimal ({currentScore}/{challenge.minScore}).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ── BCA Mobile Mockup (Round 3) ──
    if (currentRound === 2) {
      return (
        <div className="pw-mockup__wrapper pw-mockup--bca">
          <div className="pw-hardware">
            <div className="pw-hardware__volume pw-hardware__volume--up"></div>
            <div className="pw-hardware__volume pw-hardware__volume--down"></div>
            <div className="pw-hardware__power"></div>

            <div className="pw-mockup-phone pw-mockup-bca">
              <div className="pw-hardware__notch">
                <div className="pw-hardware__camera"></div>
              </div>
              <div className="pw-hardware__statusbar pw-hardware__statusbar--light">
                <span className="pw-hardware__time">09:41</span>
                <div className="pw-hardware__status-icons">
                  <div className="pw-hardware__battery-icon"></div>
                </div>
              </div>

              <div className="pw-mockup-bca__header">
                <h1>m-BCA</h1>
                <div className="pw-mockup-bca__status-light"></div>
              </div>

              <div className="pw-mockup-bca__body">
                <div className="pw-mockup-bca__card">
                  <div className="pw-mockup-bca__icon"><KeyRound size={28} /></div>
                  <h2>Kode Akses m-BCA</h2>
                  <p>Masukkan Kode Akses Anda (Kombinasi huruf dan angka)</p>

                  <div className="pw-mockup-bca__input-container">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pw-mockup-bca__input"
                      maxLength={16}
                      autoFocus
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="pw-mockup-bca__toggle">
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>

                  {currentScore < challenge.minScore && password.length > 0 && (
                    <p className="pw-mockup__error pw-mockup__error--bca">
                      Kode Akses Anda terlalu lemah! Tambahkan variasi. ({currentScore}/{challenge.minScore})
                    </p>
                  )}
                </div>

                <button
                  onClick={handleSubmitRound}
                  disabled={currentScore < challenge.minScore}
                  className={`pw-mockup-bca__btn ${currentScore >= challenge.minScore ? "pw-mockup-bca__btn--ready" : ""}`}
                >
                  OK
                </button>
              </div>

              <div className="pw-hardware__home-indicator"></div>
            </div>
          </div>
        </div>
      );
    }
  };

  return (
    <div className="pw-root">
      <div ref={politeRef} aria-live="polite" role="status" className="sr-only" />
      <div ref={assertiveRef} aria-live="assertive" role="alert" className="sr-only" />
      <DangerVignette active={isCritical} />
      {/* ── HUD ── */}
      <div className="pw-hud">
        <div className="pw-hud__left">
          <button onClick={goToHub} className="pw-hud__back">
            <ArrowLeft size={14} /><span>Kembali</span>
          </button>
          <div className="pw-hud__sep" />
          <Image src="/logo.png" alt="GenSiaga" width={72} height={22} className="pw-hud__logo" />
        </div>
        <div className="pw-hud__right">
          <div className="pw-hud__round">
            Round {currentRound + 1}/{rounds.length}
          </div>
          <div
            className={`pw-hud__timer ${isCritical ? "game-hud__timer--critical" : ""}`}
            style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}
          >
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
          </div>
          <div className="pw-hud__score">
            <Zap size={11} className="pw-hud__score-icon" />
            <span>{totalScore}</span>
          </div>
          <MuteToggle muted={muted} onToggle={toggleMuted} className="game-hud__mute" />
        </div>
      </div>

      {saveError && (
        <div className="gmail-mission" style={{ borderTop: "none", paddingTop: 0 }}>
          <p className="gmail-mission__text" style={{ color: "#eab308" }}>
            Hasil belum tersimpan ke akunmu (gangguan jaringan) — progres tetap berjalan secara lokal.
          </p>
        </div>
      )}

      {/* ── Main ── */}
      <div className="pw-main">
        <div className="pw-layout">

          {/* ── Left: Realistic UI Simulator ── */}
          <div className="pw-simulator-section">
            <div className="pw-simulator__header">
              <span className="pw-simulator__icon">{challenge.icon}</span>
              <span>Skenario: Mengamankan <strong>{challenge.account}</strong></span>
            </div>

            {/* The Simulator */}
            {renderMockupUI()}

            {/* Strength Bar Overlay */}
            <div className="pw-strength-overlay">
              <div className="pw-strength">
                <div className="pw-strength__bar">
                  <div className="pw-strength__fill" style={{ width: `${strengthPercent}%`, background: strength.color }} />
                </div>
                <div className="pw-strength__info">
                  <div className="pw-strength__label" style={{ color: strength.color }}>
                    <strength.icon size={14} />
                    <span>{strength.label}</span>
                  </div>
                  <span className="pw-strength__percent" style={{ color: strength.color }}>{strengthPercent}%</span>
                </div>
              </div>

              {/* Crack Time */}
              {password.length > 0 && (
                <div className="pw-crack">
                  <span className="pw-crack__label">Est. Crack Time (GPU):</span>
                  <span className="pw-crack__value" style={{ color: crackTime.level >= 3 ? "#4ade80" : crackTime.level >= 2 ? "#eab308" : "#ef4444" }}>
                    {crackTime.time}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── Right: Hacker Dashboard Checklist ── */}
          <div className="pw-checklist-section">
            <h3 className="pw-checklist__title">Evaluasi Keamanan Sandi</h3>
            <p className="pw-checklist__subtitle">Target Skor Minimal: {challenge.minScore}</p>

            <div className="pw-hint pw-hint--side">
              <Info size={14} className="pw-hint__icon" />
              <span>{challenge.hint}</span>
            </div>

            <div className="pw-checklist">
              {checks.map((check) => {
                const passed = evaluatePasswordCheck(check.rule, password);
                return (
                  <button
                    key={check.id}
                    className={`pw-check ${passed ? "pw-check--pass" : ""}`}
                    onClick={() => setShowTip(showTip === check.id ? null : check.id)}
                  >
                    <div className="pw-check__icon">
                      {passed ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    </div>
                    <div className="pw-check__content">
                      <div className="pw-check__row">
                        <span className="pw-check__label">{check.label}</span>
                        <span className="pw-check__points">+{check.points}</span>
                      </div>
                      {showTip === check.id && (
                        <p className="pw-check__tip">{check.tip}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Score recap */}
            <div className="pw-score-recap">
              <div className="pw-score-recap__row">
                <span>Skor Round Saat Ini</span>
                <span className="pw-score-recap__val" style={{ color: currentScore >= challenge.minScore ? '#4ade80' : '#ef4444' }}>
                  {currentScore}/{challenge.minScore}
                  <span className="pw-score-recap__max"> (Maks {maxScore})</span>
                </span>
              </div>
              {completedPasswords.length > 0 && (
                <div className="pw-score-recap__row">
                  <span>Total Skor Akumulasi</span>
                  <span className="pw-score-recap__val pw-score-recap__val--accent">{totalScore}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
