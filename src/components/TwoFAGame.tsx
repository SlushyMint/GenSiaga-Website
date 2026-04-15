"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import {
  ArrowLeft, Clock, Zap, Shield, ShieldCheck, Smartphone,
  CheckCircle2, XCircle, AlertTriangle, Lock, Key,
  Fingerprint, Copy, RefreshCw, ChevronRight, Sparkles
} from "lucide-react";

/* ─── OTP Generator ─── */
function generateOTP(length = 6): string {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
}

/* ─── Challenge Scenarios ─── */
interface TwoFAChallenge {
  id: number;
  title: string;
  description: string;
  service: string;
  icon: string;
  otpLength: number;
  timeLimit: number; // seconds for this specific OTP
  points: number;
}

const CHALLENGES: TwoFAChallenge[] = [
  {
    id: 1, title: "Login ke Email", description: "Konfirmasi login dari perangkat baru ke akunmu.",
    service: "Gmail", icon: "📧", otpLength: 6, timeLimit: 30, points: 100,
  },
  {
    id: 2, title: "Transfer Bank", description: "Verifikasi transfer Rp 5.000.000 ke rekening baru.",
    service: "BCA Mobile", icon: "🏦", otpLength: 6, timeLimit: 20, points: 150,
  },
  {
    id: 3, title: "Ganti Password", description: "Konfirmasi perubahan password akun marketplace.",
    service: "Tokopedia", icon: "🛒", otpLength: 6, timeLimit: 25, points: 120,
  },
  {
    id: 4, title: "Akses Admin Panel", description: "Verifikasi akses ke panel kontrol server.",
    service: "Cloud Console", icon: "☁️", otpLength: 8, timeLimit: 15, points: 200,
  },
  {
    id: 5, title: "Penarikan Crypto", description: "Konfirmasi withdrawal 0.5 BTC ke external wallet.",
    service: "Crypto Exchange", icon: "₿", otpLength: 6, timeLimit: 12, points: 250,
  },
];

export default function TwoFAGame() {
  const { completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  const [currentRound, setCurrentRound] = useState(0);
  const [otp, setOtp] = useState("");
  const [userInput, setUserInput] = useState<string[]>([]);
  const [otpTimer, setOtpTimer] = useState(0);
  const [roundResult, setRoundResult] = useState<"success" | "fail" | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [totalXP, setTotalXP] = useState(0);
  const [roundsCompleted, setRoundsCompleted] = useState(0);
  const [showingOTP, setShowingOTP] = useState(true);
  const [memorizeCountdown, setMemorizeCountdown] = useState(3);
  const [gamePhase, setGamePhase] = useState<"memorize" | "input" | "result">("memorize");
  
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const otpTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const challenge = CHALLENGES[currentRound];

  // Generate new OTP for round
  const startRound = useCallback(() => {
    const newOtp = generateOTP(challenge.otpLength);
    setOtp(newOtp);
    setUserInput(Array(challenge.otpLength).fill(""));
    setRoundResult(null);
    setShowingOTP(true);
    setGamePhase("memorize");
    setMemorizeCountdown(3);
    setOtpTimer(challenge.timeLimit);
  }, [challenge]);

  // Initialize first round
  useEffect(() => { startRound(); }, [startRound]);

  // Memorize countdown
  useEffect(() => {
    if (gamePhase !== "memorize") return;
    if (memorizeCountdown <= 0) {
      setShowingOTP(false);
      setGamePhase("input");
      // Focus first input
      setTimeout(() => inputRefs.current[0]?.focus(), 100);
      return;
    }
    const t = setTimeout(() => setMemorizeCountdown(memorizeCountdown - 1), 1000);
    return () => clearTimeout(t);
  }, [memorizeCountdown, gamePhase]);

  // OTP countdown timer
  useEffect(() => {
    if (gamePhase !== "input") return;
    otpTimerRef.current = setInterval(() => {
      setOtpTimer((prev) => {
        if (prev <= 1) {
          clearInterval(otpTimerRef.current!);
          setRoundResult("fail");
          setGamePhase("result");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (otpTimerRef.current) clearInterval(otpTimerRef.current); };
  }, [gamePhase]);

  // Global timer
  useEffect(() => {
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
  }, [setTimeLeft]);

  // Time's up
  useEffect(() => {
    if (timeLeft <= 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      if (otpTimerRef.current) clearInterval(otpTimerRef.current);
      const timeBonus = 0;
      completeGame(totalScore, totalXP + timeBonus, roundResult === "success");
    }
  }, [timeLeft, completeGame, totalScore, totalXP, roundResult]);

  // Handle digit input
  const handleDigitChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newInput = [...userInput];
    newInput[index] = value.slice(-1);
    setUserInput(newInput);

    // Auto-advance
    if (value && index < challenge.otpLength - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Check if complete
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

  const checkOTP = (input: string[]) => {
    if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    const entered = input.join("");
    if (entered === otp) {
      const timeBonus = Math.floor(otpTimer * 3);
      const roundScore = challenge.points + timeBonus;
      const roundXP = Math.floor(roundScore * 1.5);
      setTotalScore((prev) => prev + roundScore);
      setTotalXP((prev) => prev + roundXP);
      setRoundsCompleted((prev) => prev + 1);
      setRoundResult("success");
    } else {
      setRoundResult("fail");
    }
    setGamePhase("result");
  };

  const handleNextRound = () => {
    if (currentRound < CHALLENGES.length - 1) {
      setCurrentRound(currentRound + 1);
    } else {
      // All done
      if (timerRef.current) clearInterval(timerRef.current);
      const timeBonus = Math.floor(timeLeft * 2);
      completeGame(totalScore, totalXP + timeBonus);
    }
  };

  // After setting new round, start it
  useEffect(() => {
    if (currentRound > 0) startRound();
  }, [currentRound, startRound]);

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 20 ? "#4ade80" : timeLeft > 10 ? "#eab308" : "#ef4444";
  const otpTimerColor = otpTimer > challenge.timeLimit * 0.5 ? "#4ade80" : otpTimer > challenge.timeLimit * 0.25 ? "#eab308" : "#ef4444";
  const otpTimerPercent = (otpTimer / challenge.timeLimit) * 100;

  return (
    <div className="tfa-root">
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
            {currentRound + 1}/{CHALLENGES.length}
          </div>
          <div className="tfa-hud__timer" style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}>
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
          </div>
          <div className="tfa-hud__score">
            <Zap size={11} className="tfa-hud__score-icon" />
            <span>{totalScore}</span>
          </div>
        </div>
      </div>

      {/* ── Main ── */}
      <div className="tfa-main">
        <div className="pw-hardware">
          <div className="pw-hardware__volume pw-hardware__volume--up"></div>
          <div className="pw-hardware__volume pw-hardware__volume--down"></div>
          <div className="pw-hardware__power"></div>

          <div className="tfa-phone">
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

          {/* ── Phase: Result ── */}
          {gamePhase === "result" && (
            <div className="tfa-result">
              {roundResult === "success" ? (
                <>
                  <div className="tfa-result__icon tfa-result__icon--success">
                    <CheckCircle2 size={32} />
                  </div>
                  <h3 className="tfa-result__title tfa-result__title--success">Verifikasi Berhasil!</h3>
                  <p className="tfa-result__text">OTP berhasil diverifikasi. Akun {challenge.service} aman.</p>
                  <div className="tfa-result__bonus">
                    <Sparkles size={13} />
                    <span>+{challenge.points} poin + bonus waktu</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="tfa-result__icon tfa-result__icon--fail">
                    <XCircle size={32} />
                  </div>
                  <h3 className="tfa-result__title tfa-result__title--fail">Verifikasi Gagal</h3>
                  <p className="tfa-result__text">
                    {otpTimer <= 0 ? "Waktu habis! OTP sudah kedaluwarsa." : `Kode yang kamu masukkan salah. Kode yang benar: ${otp}`}
                  </p>
                </>
              )}

              <button onClick={handleNextRound} className="tfa-result__btn">
                <span>{currentRound < CHALLENGES.length - 1 ? `Lanjut Challenge ${currentRound + 2}` : "Lihat Hasil"}</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}

          {/* Progress Dots */}
          <div className="tfa-progress-dots">
            {CHALLENGES.map((_, i) => (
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
              {CHALLENGES.slice(0, roundsCompleted).map((c, i) => (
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
