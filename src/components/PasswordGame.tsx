"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import {
  ArrowLeft, Clock, Zap, Shield, ShieldCheck, ShieldAlert, ShieldX,
  Eye, EyeOff, RefreshCw, CheckCircle2, XCircle, AlertTriangle,
  Lock, Unlock, Info, ChevronRight, User, Key, KeyRound
} from "lucide-react";

/* ─── Password Strength Logic ─── */
interface StrengthCheck {
  id: string;
  label: string;
  test: (pw: string) => boolean;
  points: number;
  tip: string;
}

const CHECKS: StrengthCheck[] = [
  { id: "length8", label: "Minimal 8 karakter", test: (pw) => pw.length >= 8, points: 30, tip: "Password yang lebih panjang jauh lebih sulit dibobol." },
  { id: "length12", label: "12+ karakter (bonus)", test: (pw) => pw.length >= 12, points: 40, tip: "12 karakter membutuhkan jutaan tahun untuk brute-force." },
  { id: "uppercase", label: "Huruf besar (A-Z)", test: (pw) => /[A-Z]/.test(pw), points: 25, tip: "Campuran huruf besar memperbanyak kombinasi yang mungkin." },
  { id: "lowercase", label: "Huruf kecil (a-z)", test: (pw) => /[a-z]/.test(pw), points: 25, tip: "Variasi karakter membuat password lebih unpredictable." },
  { id: "number", label: "Angka (0-9)", test: (pw) => /[0-9]/.test(pw), points: 25, tip: "Angka menambah complexity, tapi jangan hanya di akhir!" },
  { id: "special", label: "Karakter spesial (!@#$%)", test: (pw) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw), points: 35, tip: "Simbol membuat password hampir mustahil ditebak dictionary attack." },
  { id: "no_common", label: "Bukan password umum", test: (pw) => !["password", "123456", "qwerty", "admin", "letmein", "welcome", "monkey", "master", "dragon", "login", "abc123", "password123"].includes(pw.toLowerCase()), points: 30, tip: "Password umum ada di setiap wordlist hacker." },
  { id: "no_sequence", label: "Tidak ada urutan beruntun", test: (pw) => !/(.)\1{2,}/.test(pw) && !/(?:abc|bcd|cde|def|efg|123|234|345|456|567|678|789)/.test(pw.toLowerCase()), points: 30, tip: "Urutan seperti '123' atau 'abc' mudah ditebak." },
];

/* ─── Crack Time Estimator ─── */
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

/* ─── Challenge Rounds ─── */
interface Challenge {
  id: number;
  scenario: string;
  account: string;
  hint: string;
  minScore: number;
  icon: string;
}

const CHALLENGES: Challenge[] = [
  { id: 1, scenario: "Buat password untuk akun media sosial", account: "Instagram", hint: "Jangan gunakan nama atau tanggal lahir!", minScore: 100, icon: "📱" },
  { id: 2, scenario: "Amankan akun email utama kamu", account: "Gmail", hint: "Email adalah kunci semua akun — buat ekstra kuat!", minScore: 160, icon: "📧" },
  { id: 3, scenario: "Lindungi akun bank digital", account: "BCA Mobile", hint: "Akun finansial butuh password terkuat. Gunakan passphrase!", minScore: 200, icon: "🏦" },
];

export default function PasswordGame() {
  const { score, xp, completeGame, goToHub, timeLeft, setTimeLeft, guestName } = useGame();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [currentRound, setCurrentRound] = useState(0);
  const [roundScores, setRoundScores] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [showTip, setShowTip] = useState<string | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [totalXP, setTotalXP] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const challenge = CHALLENGES[currentRound];
  const passedChecks = CHECKS.filter((c) => c.test(password));
  const currentScore = passedChecks.reduce((sum, c) => sum + c.points, 0);
  const maxScore = CHECKS.reduce((sum, c) => sum + c.points, 0);
  const strengthPercent = Math.min(100, Math.round((currentScore / maxScore) * 100));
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

  const handleComplete = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    const timeBonus = Math.floor(timeLeft * 2);
    completeGame(totalScore, totalXP + timeBonus);
  }, [completeGame, totalScore, totalXP, timeLeft]);

  // Timer
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { clearInterval(timerRef.current!); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [setTimeLeft]);

  // Time up → submit what we have
  useEffect(() => {
    if (timeLeft <= 0 && !submitted) {
      handleComplete();
    }
  }, [timeLeft, submitted, handleComplete]);

  const handleSubmitRound = () => {
    if (currentScore < challenge.minScore) return;
    
    const roundXP = Math.floor(currentScore * 1.5);
    const newTotalScore = totalScore + currentScore;
    const newTotalXP = totalXP + roundXP;
    
    setRoundScores([...roundScores, currentScore]);
    setTotalScore(newTotalScore);
    setTotalXP(newTotalXP);

    if (currentRound < CHALLENGES.length - 1) {
      setCurrentRound(currentRound + 1);
      setPassword("");
      setSubmitted(false);
      setShowTip(null);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      const timeBonus = Math.floor(timeLeft * 2);
      completeGame(newTotalScore, newTotalXP + timeBonus);
    }
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 45 ? "#4ade80" : timeLeft > 20 ? "#eab308" : "#ef4444";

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
            Round {currentRound + 1}/{CHALLENGES.length}
          </div>
          <div className="pw-hud__timer" style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}>
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
          </div>
          <div className="pw-hud__score">
            <Zap size={11} className="pw-hud__score-icon" />
            <span>{totalScore}</span>
          </div>
        </div>
      </div>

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
              {CHECKS.map((check) => {
                const passed = check.test(password);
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
              {roundScores.length > 0 && (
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
