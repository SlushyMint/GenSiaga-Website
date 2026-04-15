"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import FeedbackPopup from "./FeedbackPopup";
import {
  ArrowLeft, Star, Trash2, Archive, Clock, AlertTriangle,
  MoreVertical, Paperclip, Reply, Forward, Search,
  Inbox, Send, FileText, Tag, ChevronDown, RefreshCw, Settings,
  Menu, Pencil, CheckCircle2, Zap, X, Skull
} from "lucide-react";

/* ─── Red Flag Data ───────────────────────────────── */
interface RedFlag {
  id: string;
  label: string;
  explanation: string;
  points: number;
  type: "correct" | "decoy";
}

const RED_FLAGS: RedFlag[] = [
  {
    id: "domain",
    label: "support@bankk-bca.com",
    explanation: "Domain pengirim 'bankk-bca.com' adalah PALSU! Domain resmi BCA adalah 'bca.co.id'. Typosquatting seperti ini ('bankk') sering digunakan penipu agar terlihat meyakinkan.",
    points: 150,
    type: "correct",
  },
  {
    id: "urgency",
    label: "SEGERA verifikasi atau akun Anda akan DIBLOKIR dalam 24 jam!",
    explanation: "Tekanan waktu dan ancaman pemblokiran adalah taktik klasik social engineering. Bank asli TIDAK akan mengancam memblokir akun via email dengan batas waktu singkat.",
    points: 120,
    type: "correct",
  },
  {
    id: "link",
    label: "https://bit.ly/verif-bca-secure",
    explanation: "Bank resmi TIDAK PERNAH menggunakan URL shortener (bit.ly, tinyurl, dll). Link ini bisa mengarah ke situs phishing yang mencuri data loginmu.",
    points: 150,
    type: "correct",
  },
  {
    id: "greeting",
    label: "Dear Valued Customer",
    explanation: "Bank sungguhan yang memiliki datamu akan SELALU menyebut namamu. Sapaan generik 'Valued Customer' menandakan email massal dari penipu.",
    points: 100,
    type: "correct",
  },
  {
    id: "grammar",
    label: "Mohon melakukan verifikasikan data anda secepatnya",
    explanation: "Perhatikan kata 'verifikasikan' — ini bukan bahasa Indonesia baku. Email resmi bank selalu melalui proofreading ketat. Typo = red flag!",
    points: 80,
    type: "correct",
  },
];

interface Popup { flag: RedFlag; isCorrect: boolean; }

/* ─── SIDEBAR EMAILS ─────────────────────────────── */
const EMAILS = [
  {
    id: "phishing",
    from: "Tim Keamanan BCA",
    email: "support@bankk-bca.com",
    subject: "⚠️ [PENTING] Akun Anda Memerlukan Verifikasi Segera",
    preview: "Dear Valued Customer, Kami mendeteksi aktivitas...",
    time: "09:42",
    unread: true,
    flagged: false,
    hasAttachment: false,
    suspicious: true,
  },
  {
    id: "legit1",
    from: "Tokopedia",
    email: "no-reply@tokopedia.com",
    subject: "Pesananmu sudah dikirim! 📦",
    preview: "Hai! Pesanan #INV/20250413/001 sudah dalam perjalanan...",
    time: "08:30",
    unread: false,
    flagged: false,
    hasAttachment: false,
    suspicious: false,
  },
  {
    id: "legit2",
    from: "Atasan Kantor",
    email: "manager@perusahaan.co.id",
    subject: "Re: Jadwal Meeting Q2",
    preview: "Oke, meetingnya kita pindah ke Rabu jam 2 ya...",
    time: "Kemarin",
    unread: false,
    flagged: true,
    hasAttachment: true,
    suspicious: false,
  },
  {
    id: "legit3",
    from: "LinkedIn",
    email: "notifications@linkedin.com",
    subject: "5 orang melihat profilmu minggu ini",
    preview: "Lihat siapa saja yang tertarik dengan profilmu...",
    time: "Kemarin",
    unread: false,
    flagged: false,
    hasAttachment: false,
    suspicious: false,
  },
];

/* ─── Gmail-style avatar color ─── */
function getAvatarColor(name: string) {
  const colors = ["#1a73e8", "#ea4335", "#34a853", "#fbbc04", "#ff6d01", "#46bdc6", "#7baaf7", "#e37400"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

export default function PhishingGame() {
  const { guestName, score, xp, foundFlags, flagFound, completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  const [popup, setPopup] = useState<Popup | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState("phishing");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showMobileList, setShowMobileList] = useState(false);
  const [failReason, setFailReason] = useState<"hacked" | "timeout" | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalCorrectFlags = RED_FLAGS.filter((f) => f.type === "correct").length;
  const foundCorrect = foundFlags.filter((id) => RED_FLAGS.find((f) => f.id === id && f.type === "correct"));
  const progress = (foundCorrect.length / totalCorrectFlags) * 100;

  const handleComplete = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    const bonusXP = Math.floor(timeLeft * 2);
    completeGame(score, xp + bonusXP);
  }, [completeGame, score, xp, timeLeft]);

  useEffect(() => {
    if (foundCorrect.length === totalCorrectFlags && !gameOver) {
      setGameOver(true);
      // Wait for the last popup to finish (4s display + 0.3s close animation) before completing
      setTimeout(() => handleComplete(), 4800);
    }
  }, [foundCorrect.length, totalCorrectFlags, gameOver, handleComplete]);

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

  useEffect(() => {
    if (timeLeft === 0 && foundCorrect.length < totalCorrectFlags && !failReason) {
      setFailReason("timeout");
    }
  }, [timeLeft, foundCorrect.length, totalCorrectFlags, failReason]);

  const handleFlagClick = (flag: RedFlag) => {
    if (foundFlags.includes(flag.id)) return;
    if (flag.type === "correct") flagFound(flag.id, flag.points);
    setPopup({ flag, isCorrect: flag.type === "correct" });
  };

  const closePopup = () => setPopup(null);

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 30 ? "#4ade80" : timeLeft > 10 ? "#eab308" : "#ef4444";

  const FLAG_LABELS: Record<string, string> = {
    domain: "Domain palsu",
    urgency: "Ancaman waktu", 
    link: "Link shortener",
    greeting: "Sapaan generik",
    grammar: "Tata bahasa",
  };

  if (failReason) {
    const isHacked = failReason === "hacked";
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black/95 p-6 text-center animate-in fade-in duration-500 relative overflow-hidden">
        {/* Animated background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-red-600/20 rounded-full blur-[100px] pointer-events-none animate-pulse"></div>
        
        {isHacked ? (
          <Skull size={120} className="text-red-500 mb-6 drop-shadow-[0_0_30px_rgba(239,68,68,0.8)] relative z-10 animate-bounce" />
        ) : (
          <Clock size={120} className="text-red-500 mb-6 drop-shadow-[0_0_30px_rgba(239,68,68,0.8)] relative z-10 animate-bounce" />
        )}
        
        <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-red-400 to-red-700 mb-6 tracking-tighter relative z-10 uppercase" style={{ textShadow: "0 4px 20px rgba(239,68,68,0.5)" }}>
          {isHacked ? "YOU GOT HACKED!" : "WAKTU HABIS!"}
        </h1>
        
        <p className="text-red-200/90 text-lg md:text-xl max-w-lg mx-auto mb-10 leading-relaxed font-medium relative z-10 border border-red-500/30 bg-red-950/40 p-4 rounded-xl backdrop-blur-sm">
          {isHacked ? (
            <>Anda baru saja mengklik tautan phishing yang menyamar sebagai tombol resmi bank! <br className="hidden md:block" /><span className="text-red-400 font-bold mt-2 inline-block">Selalu periksa URL asli sebelum mengklik!</span></>
          ) : (
            <>Sistem keamanan Anda diretas karena Anda gagal mendeteksi semua ancaman tepat waktu! <br className="hidden md:block" /><span className="text-red-400 font-bold mt-2 inline-block">Penipu bisa bergerak sangat cepat.</span></>
          )}
        </p>
        
        <button 
          onClick={() => {
            setFailReason(null);
            goToHub();
          }} 
          className="relative z-10 px-8 py-4 bg-red-950/60 text-red-400 hover:text-red-300 hover:bg-red-900/80 font-bold text-lg rounded-full border border-red-500/50 hover:border-red-400 transition-all shadow-[0_0_20px_rgba(239,68,68,0.3)] hover:shadow-[0_0_30px_rgba(239,68,68,0.6)] flex items-center gap-2"
        >
          <ArrowLeft size={20} /> Kembali & Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="gmail-root">

      {/* ── GenSiaga Game HUD (overlay bar at top) ── */}
      <div className="gmail-hud">
        <div className="gmail-hud__left">
          <button onClick={goToHub} className="gmail-hud__back">
            <ArrowLeft size={14} />
            <span>Kembali</span>
          </button>
          <div className="gmail-hud__sep" />
          <Image src="/logo.png" alt="GenSiaga" width={72} height={22} className="gmail-hud__logo" />
        </div>

        <div className="gmail-hud__right">
          {/* Progress pill */}
          <div className="gmail-hud__progress">
            <span className="gmail-hud__label">Red Flags</span>
            <span className="gmail-hud__count">{foundCorrect.length}/{totalCorrectFlags}</span>
            <div className="gmail-hud__bar">
              <div className="gmail-hud__bar-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {/* Timer */}
          <div className="gmail-hud__timer" style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}>
            <Clock size={12} style={{ color: timerColor }} />
            <span className="gmail-hud__timer-text" style={{ color: timerColor }}>
              {minutes}:{seconds}
            </span>
          </div>

          {/* Score */}
          <div className="gmail-hud__score">
            <Zap size={11} className="gmail-hud__score-icon" />
            <span>{score}</span>
          </div>
        </div>
      </div>

      {/* ── Mission Brief ── */}
      <div className="gmail-mission">
        <AlertTriangle size={13} className="gmail-mission__icon" />
        <p className="gmail-mission__text">
          <strong>Misi:</strong> Temukan <strong className="gmail-mission__highlight">{totalCorrectFlags} red flags</strong> tersembunyi di email mencurigakan dalam inbox kamu!
        </p>
        <div className="gmail-mission__flags">
          {RED_FLAGS.map((flag) => {
            const found = foundFlags.includes(flag.id);
            return (
              <div key={flag.id} className={`gmail-mission__flag-chip ${found ? "gmail-mission__flag-chip--found" : ""}`}>
                {found ? <CheckCircle2 size={10} /> : <span className="gmail-mission__flag-dot" />}
                <span>{FLAG_LABELS[flag.id]}</span>
                {found && <span className="gmail-mission__flag-pts">+{flag.points}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Gmail UI Container ── */}
      <div className="gmail-container">
        
        {/* ── Gmail Header Bar ── */}
        <div className="gmail-topbar">
          <div className="gmail-topbar__left">
            <button className="gmail-topbar__menu" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Menu size={20} />
            </button>
            <div className="gmail-topbar__brand">
              <svg viewBox="0 0 75 24" width="75" height="24" className="gmail-topbar__gmail-logo">
                <text x="0" y="19" fontFamily="'Google Sans', Product Sans, Roboto, sans-serif" fontSize="22" fontWeight="bold" fill="#ea4335">G</text>
                <text x="16" y="19" fontFamily="'Google Sans', Product Sans, Roboto, sans-serif" fontSize="22" fontWeight="bold" fill="#4285f4">m</text>
                <text x="36" y="19" fontFamily="'Google Sans', Product Sans, Roboto, sans-serif" fontSize="22" fontWeight="bold" fill="#fbbc04">a</text>
                <text x="50" y="19" fontFamily="'Google Sans', Product Sans, Roboto, sans-serif" fontSize="22" fontWeight="bold" fill="#34a853">i</text>
                <text x="57" y="19" fontFamily="'Google Sans', Product Sans, Roboto, sans-serif" fontSize="22" fontWeight="bold" fill="#ea4335">l</text>
              </svg>
            </div>
          </div>
          <div className="gmail-topbar__search">
            <Search size={16} className="gmail-topbar__search-icon" />
            <span className="gmail-topbar__search-text">Cari di email</span>
          </div>
          <div className="gmail-topbar__right">
            <button className="gmail-topbar__icon-btn"><Settings size={18} /></button>
            <div className="gmail-topbar__avatar" style={{ background: getAvatarColor(guestName) }}>
              {guestName?.[0]?.toUpperCase() || "G"}
            </div>
          </div>
        </div>

        <div className="gmail-body">

          {/* ── Sidebar ── */}
          <aside className={`gmail-sidebar ${sidebarOpen ? "gmail-sidebar--open" : ""}`}>
            <button className="gmail-sidebar__compose">
              <Pencil size={16} />
              <span>Tulis</span>
            </button>

            <nav className="gmail-sidebar__nav">
              {[
                { icon: Inbox, label: "Kotak Masuk", count: 1, active: true },
                { icon: Star, label: "Berbintang", count: 1, active: false },
                { icon: Send, label: "Terkirim", count: 0, active: false },
                { icon: FileText, label: "Draf", count: 0, active: false },
                { icon: Tag, label: "Spam", count: 3, active: false },
                { icon: Trash2, label: "Sampah", count: 0, active: false },
              ].map((item) => (
                <div key={item.label}
                  className={`gmail-sidebar__item ${item.active ? "gmail-sidebar__item--active" : ""}`}>
                  <item.icon size={18} strokeWidth={1.6} />
                  <span className="gmail-sidebar__item-label">{item.label}</span>
                  {item.count > 0 && (
                    <span className="gmail-sidebar__item-count">{item.count}</span>
                  )}
                </div>
              ))}
            </nav>
          </aside>

          {/* ── Mobile overlay ── */}
          {sidebarOpen && <div className="gmail-sidebar__overlay" onClick={() => setSidebarOpen(false)} />}

          {/* ── Main Area ── */}
          <div className="gmail-main">
            
            {/* Email list toolbar */}
            <div className="gmail-toolbar">
              <div className="gmail-toolbar__left">
                <input type="checkbox" className="gmail-toolbar__checkbox" />
                <ChevronDown size={12} className="gmail-toolbar__chevron" />
              </div>
              <div className="gmail-toolbar__actions">
                <button className="gmail-toolbar__btn"><RefreshCw size={15} /></button>
                <button className="gmail-toolbar__btn"><MoreVertical size={15} /></button>
              </div>
              <div className="gmail-toolbar__spacer" />
              <span className="gmail-toolbar__info">1-{EMAILS.length} of {EMAILS.length}</span>
            </div>

            <div className="gmail-content">
              
              {/* ── Email List ── */}
              <div className={`gmail-list ${showMobileList ? "" : "gmail-list--hidden-mobile"}`}>
                {EMAILS.map((email) => (
                  <button
                    key={email.id}
                    onClick={() => { setSelectedEmail(email.id); setShowMobileList(false); }}
                    className={`gmail-list__item ${selectedEmail === email.id ? "gmail-list__item--selected" : ""} ${email.unread ? "gmail-list__item--unread" : ""}`}
                  >
                    <div className="gmail-list__avatar" style={{ background: getAvatarColor(email.from) }}>
                      {email.from[0]}
                    </div>
                    <div className="gmail-list__info">
                      <div className="gmail-list__top">
                        <span className="gmail-list__from">{email.from}</span>
                        <span className="gmail-list__time">{email.time}</span>
                      </div>
                      <div className="gmail-list__subject">{email.subject}</div>
                      <div className="gmail-list__preview">{email.preview}</div>
                    </div>
                    <div className="gmail-list__icons">
                      {email.flagged && <Star size={14} className="gmail-list__star gmail-list__star--active" />}
                      {email.hasAttachment && <Paperclip size={12} className="gmail-list__attachment" />}
                    </div>
                  </button>
                ))}
              </div>

              {/* ── Email Reader ── */}
              <div className={`gmail-reader ${showMobileList ? "gmail-reader--hidden-mobile" : ""}`}>
                
                {/* Mobile back button */}
                <button className="gmail-reader__mobile-back" onClick={() => setShowMobileList(true)}>
                  <ArrowLeft size={18} />
                </button>

                {selectedEmail === "phishing" ? (
                  <div className="gmail-reader__inner">
                    {/* Subject */}
                    <div className="gmail-reader__subject-row">
                      <h2 className="gmail-reader__subject">
                        [PENTING] Akun BCA Anda Memerlukan Verifikasi Segera
                      </h2>
                      <div className="gmail-reader__subject-actions">
                        <button className="gmail-reader__action-btn"><Archive size={18} /></button>
                        <button className="gmail-reader__action-btn"><Trash2 size={18} /></button>
                        <button className="gmail-reader__action-btn"><MoreVertical size={18} /></button>
                      </div>
                    </div>

                    {/* Sender info */}
                    <div className="gmail-reader__sender">
                      <div className="gmail-reader__sender-avatar" style={{ background: "#ea4335" }}>
                        B
                      </div>
                      <div className="gmail-reader__sender-info">
                        <div className="gmail-reader__sender-row">
                          <span className="gmail-reader__sender-name">Tim Keamanan BCA</span>
                          <button
                            id="flag-domain"
                            onClick={() => handleFlagClick(RED_FLAGS[0])}
                            className={`gmail-reader__flag-btn gmail-reader__flag-email ${foundFlags.includes("domain") ? "gmail-reader__flag-btn--found" : ""}`}
                          >
                            &lt;{RED_FLAGS[0].label}&gt;
                          </button>
                        </div>
                        <div className="gmail-reader__sender-to">
                          kepada saya <ChevronDown size={12} />
                        </div>
                      </div>
                      <div className="gmail-reader__date">13 Apr 2025, 09:42</div>
                    </div>

                    {/* Email Body */}
                    <div className="gmail-reader__body">
                      <p>
                        <button
                          id="flag-greeting"
                          onClick={() => handleFlagClick(RED_FLAGS[3])}
                          className={`gmail-reader__flag-btn gmail-reader__flag-inline ${foundFlags.includes("greeting") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {RED_FLAGS[3].label}
                        </button>,
                      </p>

                      <p>
                        Kami dari Tim Keamanan Bank Central Asia (BCA) ingin menginformasikan bahwa sistem kami telah mendeteksi <strong>aktivitas login yang tidak biasa</strong> pada akun Anda dari perangkat yang tidak dikenal.
                      </p>

                      <p>
                        Untuk melindungi keamanan akun Anda, kami perlu melakukan verifikasi identitas pemilik akun.
                      </p>

                      {/* Urgency warning box */}
                      <div className="gmail-reader__warning-box">
                        <AlertTriangle size={16} className="gmail-reader__warning-icon" />
                        <button
                          id="flag-urgency"
                          onClick={() => handleFlagClick(RED_FLAGS[1])}
                          className={`gmail-reader__flag-btn gmail-reader__flag-urgency ${foundFlags.includes("urgency") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {RED_FLAGS[1].label}
                        </button>
                      </div>

                      <p>
                        <button
                          id="flag-grammar"
                          onClick={() => handleFlagClick(RED_FLAGS[4])}
                          className={`gmail-reader__flag-btn gmail-reader__flag-inline ${foundFlags.includes("grammar") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {RED_FLAGS[4].label}
                        </button>{" "}
                        untuk menghindari pemblokiran akun BCA Mobile dan m-BCA Anda.
                      </p>

                      {/* Fake CTA button */}
                      <div className="gmail-reader__cta-wrapper flex flex-col items-start gap-2 mt-4">
                        <button
                          onClick={() => {
                            if (foundFlags.includes("link")) return;
                            setFailReason("hacked"); // TRAP TRIGGERED!
                          }}
                          className={`gmail-reader__cta-btn ${foundFlags.includes("link") ? "bg-green-500/10 text-green-500 border-green-500/30 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700 text-white shadow-md"} px-5 py-2.5 rounded-md font-medium transition-all`}
                        >
                          {foundFlags.includes("link") ? "✓ Link Phishing Terditeksi" : "Verifikasi Identitas Sekarang"}
                        </button>
                        
                        <button
                          id="flag-link"
                          onClick={() => handleFlagClick(RED_FLAGS[2])}
                          className={`text-sm bg-transparent border-none p-0 cursor-pointer transition-colors ${foundFlags.includes("link") ? "text-green-400 line-through decoration-green-400/50" : "text-blue-500 hover:text-blue-400 hover:underline"}`}
                          title="Klik untuk menandai indikasi phishing ini"
                        >
                          {RED_FLAGS[2].label}
                        </button>
                      </div>

                      <p className="gmail-reader__disclaimer">
                        Jika Anda tidak melakukan verifikasi dalam waktu yang ditentukan, akun Anda akan ditangguhkan secara otomatis demi keamanan.
                      </p>

                      {/* Signature */}
                      <div className="gmail-reader__signature">
                        <p>Hormat kami,</p>
                        <p><strong>Tim Keamanan BCA</strong></p>
                        <p className="gmail-reader__signature-detail">PT Bank Central Asia Tbk · Menara BCA, Grand Indonesia</p>
                        <p className="gmail-reader__signature-detail">Jl. M.H. Thamrin No.1, Jakarta 10310</p>
                        <p className="gmail-reader__signature-small">© 2025 Bank Central Asia. All rights reserved.</p>
                      </div>
                    </div>

                    {/* Reply bar */}
                    <div className="gmail-reader__reply-bar">
                      <button className="gmail-reader__reply-btn">
                        <Reply size={16} />
                        <span>Balas</span>
                      </button>
                      <button className="gmail-reader__reply-btn">
                        <Forward size={16} />
                        <span>Teruskan</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Safe email placeholder */
                  <div className="gmail-reader__safe">
                    <Inbox size={48} className="gmail-reader__safe-icon" />
                    <p className="gmail-reader__safe-title">Email ini aman</p>
                    <p className="gmail-reader__safe-hint">Periksa email mencurigakan di inbox untuk menemukan red flags!</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Popup overlay */}
      {popup && <FeedbackPopup flag={popup.flag} isCorrect={popup.isCorrect} onClose={closePopup} />}
    </div>
  );
}
