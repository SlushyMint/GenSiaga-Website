"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import { submitTwoFAAttempt } from "@/lib/attempts/actions";
import { scoreTwoFAAttempt } from "@/lib/scoring/twoFA";
import type { TwoFARoundResult, TwoFAScenarioContent } from "@/lib/scoring/types";
import { loadScenarioForGame } from "@/lib/scenarios/load";
import type { DifficultyTier } from "@/lib/scenarios/resolve";
import { useAnnouncer } from "@/lib/a11y/useAnnouncer";
import { useSfx } from "@/lib/audio/useSfx";
import MuteToggle from "./MuteToggle";
import DangerVignette from "./DangerVignette";
import {
  ArrowLeft, Clock, Zap, Shield,
  CheckCircle2, XCircle, AlertTriangle, Key,
  Fingerprint, RefreshCw, ChevronRight, Sparkles
} from "lucide-react";

const GAME_KEY = "2fa-quest";

/* ─── OTP Generator (ephemeral client-side randomness — see scoring/types.ts) ─── */
function generateOTP(length = 6): string {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
}

export default function TwoFAGame({ difficulty }: { difficulty: DifficultyTier }) {
  const { completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  const [currentRound, setCurrentRound] = useState(0);
  const [otp, setOtp] = useState("");
  const [userInput, setUserInput] = useState<string[]>([]);
  const [otpTimer, setOtpTimer] = useState(0);
  const [roundResult, setRoundResult] = useState<"success" | "fail" | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [roundsCompleted, setRoundsCompleted] = useState(0);
  // "request" is the share_request kind's phase: the code has arrived and
  // someone is asking for it. Reached instead of "input" for those rounds.
  const [gamePhase, setGamePhase] = useState<"memorize" | "input" | "request" | "result">("memorize");
  const [memorizeCountdown, setMemorizeCountdown] = useState(3);
  // Short-lived flag that drives the shake animation on a wrong/expired OTP;
  // cleared by the animation's own timeout so it can re-trigger next round.
  const [shakePhone, setShakePhone] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const otpTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const roundResultsRef = useRef<TwoFARoundResult[]>([]);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const timeWarningsFiredRef = useRef<Set<number>>(new Set());
  const { politeRef, assertiveRef, announce } = useAnnouncer();
  const { play, muted, toggleMuted } = useSfx();

  const [scenario, setScenario] = useState<{ id: string; version: number; content: TwoFAScenarioContent } | null>(null);
  const [loadingScenario, setLoadingScenario] = useState(true);
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const hasSubmittedRef = useRef(false);
  const [clientToken] = useState<string>(() => crypto.randomUUID());

  useEffect(() => {
    let cancelled = false;

    async function loadScenario() {
      setLoadingScenario(true);
      setScenarioError(null);
      const loaded = await loadScenarioForGame<TwoFAScenarioContent>(GAME_KEY, difficulty);

      if (cancelled) return;

      if (!loaded) {
        setScenarioError("Gagal memuat skenario. Coba lagi.");
        setLoadingScenario(false);
        return;
      }

      // Seed the session clock from scenario content rather than the
      // hardcoded per-game constant: a variant with more rounds (e.g. the
      // added share_request scam rounds) needs a longer budget, and the
      // server's time-bonus maths reads the same content.
      if (loaded.content.timeLimitSeconds) setTimeLeft(loaded.content.timeLimitSeconds);

      setScenario({ id: loaded.id, version: loaded.version, content: loaded.content });
      setLoadingScenario(false);
    }

    loadScenario();
    return () => { cancelled = true; };
  }, [retryKey, difficulty, setTimeLeft]);

  const challenges = scenario?.content.challenges ?? [];
  const challenge = challenges[currentRound];
  const isShareRound = (challenge?.kind ?? "entry") === "share_request";

  // Generate new OTP for round
  const startRound = useCallback(() => {
    if (!challenge) return;
    const newOtp = generateOTP(challenge.otpLength);
    setOtp(newOtp);
    setUserInput(Array(challenge.otpLength).fill(""));
    setRoundResult(null);
    setGamePhase("memorize");
    setMemorizeCountdown(3);
    setOtpTimer(challenge.timeLimitSeconds);
    announce(`Challenge ${currentRound + 1} dari ${challenges.length}: ${challenge.title}, ${challenge.service}`, "assertive");
  }, [challenge, currentRound, challenges.length, announce]);

  // Initialize first round once scenario loads, and re-initialize on every
  // subsequent round advance (currentRound change) — mirrors the original
  // component's two-effect split so `startRound` always closes over the
  // freshly-advanced `challenge`, not a stale one from the click handler.
  useEffect(() => {
    if (challenge) startRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(challenge)]);

  useEffect(() => {
    if (currentRound > 0 && challenge) startRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRound]);

  // Memorize countdown
  useEffect(() => {
    if (gamePhase !== "memorize") return;
    if (memorizeCountdown <= 0) {
      // share_request rounds skip typing entirely — the code has arrived
      // and the test is what you do when someone asks for it.
      if (isShareRound) {
        setGamePhase("request");
      } else {
        setGamePhase("input");
        setTimeout(() => inputRefs.current[0]?.focus(), 100);
      }
      return;
    }
    const t = setTimeout(() => setMemorizeCountdown(memorizeCountdown - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memorizeCountdown, gamePhase]);

  const submitResult = useCallback(
    async (rounds: TwoFARoundResult[], overallRemainingSeconds: number) => {
      if (!scenario || hasSubmittedRef.current) return null;
      hasSubmittedRef.current = true;

      const payload = { clientToken, scenarioId: scenario.id, rounds, overallRemainingSeconds };

      try {
        const result = await submitTwoFAAttempt(payload);
        return result.score;
      } catch {
        setSaveError(true);
        return scoreTwoFAAttempt(scenario.content, payload);
      }
    },
    [scenario, clientToken]
  );

  const finalize = useCallback(
    async (overallRemainingSeconds: number, isWin: boolean) => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (otpTimerRef.current) clearInterval(otpTimerRef.current);
      const breakdown = await submitResult(roundResultsRef.current, overallRemainingSeconds);
      completeGame(breakdown?.totalPoints ?? totalScore, breakdown?.xp ?? 0, isWin);
    },
    [submitResult, completeGame, totalScore]
  );

  // OTP countdown timer. Deliberately only runs during "input": a
  // share_request round is a judgment call, not a speed test, so there's no
  // per-round clock pressuring the player toward a hasty answer (the global
  // game timer still bounds the whole session).
  useEffect(() => {
    if (gamePhase !== "input") return;
    otpTimerRef.current = setInterval(() => {
      setOtpTimer((prev) => {
        if (prev <= 1) {
          clearInterval(otpTimerRef.current!);
          roundResultsRef.current = [...roundResultsRef.current, { challengeId: challenge!.id, matched: false, remainingSeconds: 0 }];
          setRoundResult("fail");
          play("wrong");
          setShakePhone(true);
          setGamePhase("result");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (otpTimerRef.current) clearInterval(otpTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gamePhase]);

  // Global timer
  useEffect(() => {
    if (loadingScenario || scenarioError) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [setTimeLeft, loadingScenario, scenarioError]);

  // Time's up — mirrors the original component: an early timeout only
  // counts as a win if the last round attempted actually succeeded, unlike
  // reaching the natural end via handleNextRound (always a completion).
  useEffect(() => {
    if (timeLeft <= 0 && !hasSubmittedRef.current && scenario) {
      void finalize(0, roundResult === "success");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, scenario]);

  // One-shot assertive timer warnings at the same thresholds the HUD color
  // already uses — edge-triggered so they never repeat per-second.
  useEffect(() => {
    for (const t of [20, 10]) {
      if (timeLeft === t && !timeWarningsFiredRef.current.has(t)) {
        timeWarningsFiredRef.current.add(t);
        play("tick");
        announce(`Waktu tersisa ${t} detik!`, "assertive");
      }
    }
  }, [timeLeft, announce, play]);

  // Move focus to the result heading — announces the outcome and puts a
  // screen reader user right before the "Lanjut"/"Lihat Hasil" button.
  useEffect(() => {
    if (gamePhase === "result") resultHeadingRef.current?.focus();
  }, [gamePhase]);

  // Clear the shake flag once the animation has run, so the next wrong
  // answer re-triggers it rather than the class sitting there permanently.
  useEffect(() => {
    if (!shakePhone) return;
    const t = setTimeout(() => setShakePhone(false), 500);
    return () => clearTimeout(t);
  }, [shakePhone]);

  const checkOTP = (input: string[]) => {
    if (!challenge) return;
    if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    const entered = input.join("");
    const matched = entered === otp;
    roundResultsRef.current = [
      ...roundResultsRef.current,
      { challengeId: challenge.id, matched, remainingSeconds: matched ? otpTimer : 0 },
    ];

    if (matched) {
      const timeBonus = Math.floor(otpTimer * 3);
      const roundScore = challenge.points + timeBonus;
      setTotalScore((prev) => prev + roundScore);
      setRoundsCompleted((prev) => prev + 1);
      setRoundResult("success");
      play("correct");
    } else {
      setRoundResult("fail");
      play("wrong");
      setShakePhone(true);
    }
    setGamePhase("result");
  };

  // share_request round: the only thing being tested is whether the player
  // hands the code over. Refusing is correct.
  const handleShareChoice = (shared: boolean) => {
    if (!challenge) return;
    roundResultsRef.current = [
      ...roundResultsRef.current,
      { challengeId: challenge.id, matched: false, remainingSeconds: 0, shared },
    ];

    if (shared) {
      setRoundResult("fail");
      play("wrong");
      setShakePhone(true);
    } else {
      const roundScore = challenge.points;
      setTotalScore((prev) => prev + roundScore);
      setRoundsCompleted((prev) => prev + 1);
      setRoundResult("success");
      play("correct");
    }
    setGamePhase("result");
  };

  // Handle digit input
  const handleDigitChange = (index: number, value: string) => {
    if (!challenge || !/^\d*$/.test(value)) return;
    const newInput = [...userInput];
    newInput[index] = value.slice(-1);
    setUserInput(newInput);

    if (value && index < challenge.otpLength - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newInput.every((d) => d !== "")) {
      setTimeout(() => checkOTP(newInput), 200);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !userInput[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    if (!challenge) return;
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, challenge.otpLength);
    if (pasted.length === 0) return;
    const newInput = [...userInput];
    for (let i = 0; i < pasted.length; i++) {
      newInput[i] = pasted[i];
    }
    setUserInput(newInput);
    if (newInput.every((d) => d !== "")) {
      setTimeout(() => checkOTP(newInput), 200);
    }
  };

  const handleNextRound = () => {
    if (currentRound < challenges.length - 1) {
      setCurrentRound(currentRound + 1);
    } else {
      void finalize(timeLeft, true);
    }
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 20 ? "#4ade80" : timeLeft > 10 ? "#eab308" : "#ef4444";
  // Same threshold in all four games so "danger" reads consistently.
  const isCritical = timeLeft <= 10 && timeLeft > 0;
  const otpTimerColor = challenge && otpTimer > challenge.timeLimitSeconds * 0.5 ? "#4ade80" : challenge && otpTimer > challenge.timeLimitSeconds * 0.25 ? "#eab308" : "#ef4444";
  const otpTimerPercent = challenge ? (otpTimer / challenge.timeLimitSeconds) * 100 : 0;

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

  return (
    <div className="tfa-root">
      <div ref={politeRef} aria-live="polite" role="status" className="sr-only" />
      <div ref={assertiveRef} aria-live="assertive" role="alert" className="sr-only" />
      <DangerVignette active={isCritical} />
      {/* ── HUD ── */}
      <div className="tfa-hud">
        <div className="tfa-hud__left">
          <button onClick={goToHub} className="tfa-hud__back">
            <ArrowLeft size={14} /><span>Kembali</span>
          </button>
          <div className="tfa-hud__sep" />
          <Image src="/logo.png" alt="GenSiaga" width={72} height={22} className="tfa-hud__logo" />
        </div>
        <div className="tfa-hud__right">
          <div className="tfa-hud__round">
            {currentRound + 1}/{challenges.length}
          </div>
          <div
            className={`tfa-hud__timer ${isCritical ? "game-hud__timer--critical" : ""}`}
            style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}
          >
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
          </div>
          <div className="tfa-hud__score">
            <Zap size={11} className="tfa-hud__score-icon" />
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
      <div className="tfa-main">
        <div className="pw-hardware">
          <div className="pw-hardware__volume pw-hardware__volume--up"></div>
          <div className="pw-hardware__volume pw-hardware__volume--down"></div>
          <div className="pw-hardware__power"></div>

          <div className={`tfa-phone ${shakePhone ? "game-shake" : ""}`}>
            <div className="pw-hardware__notch">
              <div className="pw-hardware__camera"></div>
            </div>

            <div className="pw-hardware__statusbar pw-hardware__statusbar--light">
              <span className="pw-hardware__time">09:42</span>
              <div className="pw-hardware__status-icons">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z"/></svg>
                <div className="pw-hardware__battery-icon"></div>
              </div>
            </div>

          {/* App Header */}
          <div className="tfa-app__header">
            <Fingerprint size={20} />
            <span className="tfa-app__header-title">GenSiaga Authenticator</span>
          </div>

          {/* Challenge Info */}
          <div className="tfa-challenge">
            <div className="tfa-challenge__icon">{challenge.icon}</div>
            <div className="tfa-challenge__info">
              <h3 className="tfa-challenge__title">{challenge.title}</h3>
              <p className="tfa-challenge__service">{challenge.service}</p>
            </div>
            <div className="tfa-challenge__points">+{challenge.points}</div>
          </div>

          <p className="tfa-challenge__desc">{challenge.description}</p>

          {/* ── Phase: Memorize ── */}
          {gamePhase === "memorize" && (
            <div className="tfa-memorize">
              <div className="tfa-memorize__label">
                <Key size={14} />
                <span>Kode OTP kamu:</span>
              </div>
              <div className="tfa-otp-display">
                {otp.split("").map((digit, i) => (
                  <div key={i} className="tfa-otp-display__digit">{digit}</div>
                ))}
              </div>
              <div className="tfa-memorize__countdown">
                <AlertTriangle size={13} />
                <span>Hafalkan! Menghilang dalam <strong>{memorizeCountdown}</strong> detik</span>
              </div>
            </div>
          )}

          {/* ── Phase: Input ── */}
          {gamePhase === "input" && (
            <div className="tfa-input-phase">
              {/* OTP Timer Ring */}
              <div className="tfa-otp-timer">
                <svg viewBox="0 0 80 80" className="tfa-otp-timer__svg">
                  <circle cx="40" cy="40" r="35" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
                  <circle cx="40" cy="40" r="35" fill="none" stroke={otpTimerColor} strokeWidth="4"
                    strokeDasharray={`${2 * Math.PI * 35}`}
                    strokeDashoffset={`${2 * Math.PI * 35 * (1 - otpTimerPercent / 100)}`}
                    strokeLinecap="round"
                    style={{ transition: "stroke-dashoffset 1s linear", transform: "rotate(-90deg)", transformOrigin: "center" }}
                  />
                </svg>
                <span className="tfa-otp-timer__text" style={{ color: otpTimerColor }}>{otpTimer}s</span>
              </div>

              <p className="tfa-input-phase__label">Masukkan kode OTP:</p>

              {/* OTP Input Boxes */}
              <div className="tfa-otp-input" onPaste={handlePaste}>
                {Array.from({ length: challenge.otpLength }).map((_, i) => (
                  <input
                    key={i}
                    ref={(el) => { inputRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={userInput[i] || ""}
                    onChange={(e) => handleDigitChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    className="tfa-otp-input__box"
                    autoComplete="off"
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── Phase: Share request (the OTP just arrived and someone is
                 asking for it — refusing is the correct answer) ── */}
          {gamePhase === "request" && (
            <div className="tfa-request">
              <div className="tfa-request__code">
                <Key size={13} />
                <span>Kode aktif: <strong>{otp}</strong></span>
              </div>

              <div className="tfa-request__chat">
                <div className="tfa-request__sender">{challenge.requestSender ?? "Nomor tidak dikenal"}</div>
                <div className="tfa-request__bubble">{challenge.requestMessage}</div>
              </div>

              <p className="tfa-request__prompt">Apa yang kamu lakukan?</p>
              <div className="tfa-request__actions">
                <button type="button" className="tfa-request__btn tfa-request__btn--danger" onClick={() => handleShareChoice(true)}>
                  Kirim kodenya
                </button>
                <button type="button" className="tfa-request__btn tfa-request__btn--safe" onClick={() => handleShareChoice(false)}>
                  Tolak &amp; laporkan
                </button>
              </div>
            </div>
          )}

          {/* ── Phase: Result ── */}
          {gamePhase === "result" && (
            <div className="tfa-result">
              {roundResult === "success" ? (
                <>
                  <div className="tfa-result__icon tfa-result__icon--success">
                    <CheckCircle2 size={32} />
                  </div>
                  <h3 ref={resultHeadingRef} tabIndex={-1} className="tfa-result__title tfa-result__title--success outline-none">
                    {isShareRound ? "Tepat! Kode Aman" : "Verifikasi Berhasil!"}
                  </h3>
                  <p className="tfa-result__text">
                    {isShareRound
                      ? challenge.requestExplanation
                      : `OTP berhasil diverifikasi. Akun ${challenge.service} aman.`}
                  </p>
                  <div className="tfa-result__bonus">
                    <Sparkles size={13} />
                    <span>+{challenge.points} poin{isShareRound ? "" : " + bonus waktu"}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="tfa-result__icon tfa-result__icon--fail">
                    <XCircle size={32} />
                  </div>
                  <h3 ref={resultHeadingRef} tabIndex={-1} className="tfa-result__title tfa-result__title--fail outline-none">
                    {isShareRound ? "Kode Bocor!" : "Verifikasi Gagal"}
                  </h3>
                  <p className="tfa-result__text">
                    {isShareRound
                      ? challenge.requestExplanation
                      : otpTimer <= 0
                        ? "Waktu habis! OTP sudah kedaluwarsa."
                        : `Kode yang kamu masukkan salah. Kode yang benar: ${otp}`}
                  </p>
                </>
              )}

              <button onClick={handleNextRound} className="tfa-result__btn">
                <span>{currentRound < challenges.length - 1 ? `Lanjut Challenge ${currentRound + 2}` : "Lihat Hasil"}</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}

          {/* Progress Dots */}
          <div className="tfa-progress-dots">
            {challenges.map((_, i) => (
              <div key={i} className={`tfa-dot ${i < currentRound ? "tfa-dot--done" : i === currentRound ? "tfa-dot--active" : ""}`} />
            ))}
          </div>
          </div>
          <div className="pw-hardware__home-indicator"></div>
        </div>

        {/* ── Side Info Panel ── */}
        <div className="tfa-info-panel">
          <h3 className="tfa-info__title">
            <Shield size={16} />
            <span>Apa itu 2FA?</span>
          </h3>
          <p className="tfa-info__text">
            Two-Factor Authentication (2FA) menambahkan lapisan keamanan ekstra. Bahkan jika password-mu bocor,
            tanpa kode OTP penyerang tidak bisa masuk ke akunmu.
          </p>

          <div className="tfa-info__stats">
            <div className="tfa-info__stat">
              <span className="tfa-info__stat-value">99.9%</span>
              <span className="tfa-info__stat-label">Serangan dicegah dengan 2FA</span>
            </div>
            <div className="tfa-info__stat">
              <span className="tfa-info__stat-value">80%</span>
              <span className="tfa-info__stat-label">Breach akibat password lemah</span>
            </div>
          </div>

          <div className="tfa-info__tips">
            <h4>Tips Keamanan OTP:</h4>
            <ul>
              <li>Jangan pernah bagikan kode OTP ke siapapun</li>
              <li>Gunakan authenticator app, bukan SMS jika bisa</li>
              <li>Aktifkan 2FA di semua akun penting</li>
              <li>Simpan backup codes di tempat aman</li>
            </ul>
          </div>

          {/* Round History */}
          {roundsCompleted > 0 && (
            <div className="tfa-history">
              <h4>Riwayat Challenge:</h4>
              {challenges.slice(0, roundsCompleted).map((c, i) => (
                <div key={i} className="tfa-history__item">
                  <CheckCircle2 size={13} className="tfa-history__icon" />
                  <span>{c.service}</span>
                  <span className="tfa-history__score">+{c.points}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
