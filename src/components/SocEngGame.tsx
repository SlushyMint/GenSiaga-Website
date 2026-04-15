"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import { ArrowLeft, Clock, Zap, CheckCircle2, XCircle, ChevronRight, Package, User, MoreVertical, Phone, Video } from "lucide-react";

type NodeId = 'start' | 'ask_why_apk' | 'ask_photo' | 'win_block' | 'lose_apk';

interface ChatMessage {
  id: string;
  sender: 'scammer' | 'player';
  text: string;
  isApk?: boolean;
}

interface DialogueOption {
  text: string;
  nextNode: NodeId;
  action?: 'win' | 'lose';
}

interface DialogueNode {
  scammerMessages: { text: string; delay: number; isApk?: boolean }[];
  options: DialogueOption[];
}

export default function SocEngGame() {
  const { guestName, completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  
  const DIALOGUE_TREE: Record<NodeId, DialogueNode> = {
    start: {
      scammerMessages: [
        { text: `Pagi kak, benar atas nama ${guestName}? Ini dari J&T Express paketnya mau di antar.`, delay: 1500 },
        { text: "Minta tolong di cek dulu resinya sudah benar apa belum ya 🙏", delay: 1500 },
        { text: "Cek resi 👉", delay: 1000 },
        { text: "Resi_J&T_Express.apk", delay: 500, isApk: true }
      ],
      options: [
        { text: "Wah oke mas, saya download resinya.", nextNode: "lose_apk", action: "lose" },
        { text: "Loh kok bentuk filenya .apk mas? Biasanya kan dikirim foto / link web.", nextNode: "ask_why_apk" },
        { text: "[LAPOR & BLOKIR NOMOR]", nextNode: "win_block", action: "win" }
      ]
    },
    ask_why_apk: {
      scammerMessages: [
        { text: "Itu sistem baru dari kantor pusat kak 😅", delay: 2000 },
        { text: "Langsung di download dan izinkan instalasi aja biar otomatis ngebuka foto paketnya. Aman kok.", delay: 2000 }
      ],
      options: [
        { text: "Oh sistem baru ya, baiklah saya install.", nextNode: "lose_apk", action: "lose" },
        { text: "Ah penipu ya kamu! Berkedok kurir. [BLOKIR]", nextNode: "win_block", action: "win" },
        { text: "Bisa kirim foto resinya langsung lewat WA aja ngga mas? Saya gamau install apk aneh.", nextNode: "ask_photo" }
      ]
    },
    ask_photo: {
      scammerMessages: [
        { text: "Aduh fitur HP saya lagi error kak gabisa ngirim gambar 😭", delay: 2000 },
        { text: "Tolong di pakai apknya aja kak, aplikasinya kecil kok cuma buat cek resi.", delay: 2000 }
      ],
      options: [
        { text: "Yauda deh saya install.", nextNode: "lose_apk", action: "lose" },
        { text: "[BLOKIR NOMOR]", nextNode: "win_block", action: "win" }
      ]
    },
    win_block: { scammerMessages: [], options: [] },
    lose_apk: { scammerMessages: [], options: [] }
  };

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<NodeId>("start");
  const [isTyping, setIsTyping] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [gameResult, setGameResult] = useState<"win" | "lose" | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, isTyping, showOptions]);

  // Global Time Loop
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

  // Handle timeout
  useEffect(() => {
    if (timeLeft <= 0 && !gameResult) {
      setGameResult("lose");
    }
  }, [timeLeft, gameResult]);

  // Handle entering a node
  useEffect(() => {
    let isCancelled = false;
    const playNode = async () => {
      const node = DIALOGUE_TREE[currentNodeId];
      if (!node) return;

      setShowOptions(false);

      if (node.scammerMessages.length > 0) {
        setIsTyping(true);
        for (const msg of node.scammerMessages) {
          await new Promise((r) => setTimeout(r, msg.delay));
          if (isCancelled) return;
          setChatHistory((prev) => [
            ...prev,
            { id: Math.random().toString(), sender: "scammer", text: msg.text, isApk: msg.isApk }
          ]);
        }
        setIsTyping(false);
      }
      
      if (!isCancelled && !gameResult) {
        setShowOptions(true);
      }
    };

    playNode();

    return () => { isCancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentNodeId]);

  const handleOptionClick = (option: DialogueOption) => {
    setShowOptions(false);
    // Add player message
    setChatHistory((prev) => [
      ...prev,
      { id: Math.random().toString(), sender: "player", text: option.text }
    ]);

    if (option.action === "lose") {
      setTimeout(() => setGameResult("lose"), 1000);
    } else if (option.action === "win") {
      setTimeout(() => setGameResult("win"), 1000);
    } else {
      setTimeout(() => setCurrentNodeId(option.nextNode), 500);
    }
  };

  const handleComplete = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    const timeBonus = gameResult === "win" ? Math.floor(timeLeft * 2) : 0;
    const baseScore = gameResult === "win" ? 350 : 0;
    completeGame(baseScore, baseScore + timeBonus, gameResult === "win");
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 30 ? "#4ade80" : timeLeft > 15 ? "#eab308" : "#ef4444";

  return (
    <div className="tfa-root">
      {/* ── HUD (Reused) ── */}
      <div className="tfa-hud">
        <div className="tfa-hud__left">
          <button onClick={goToHub} className="tfa-hud__back">
            <ArrowLeft size={14} /><span>Kembali</span>
          </button>
          <div className="tfa-hud__sep" />
          <Image src="/logo.png" alt="GenSiaga" width={72} height={22} className="tfa-hud__logo" />
        </div>
        <div className="tfa-hud__right">
          <div className="tfa-hud__timer" style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}>
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
          </div>
        </div>
      </div>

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

            {/* ==== SEC ENG CHAT UI ==== */}
            {!gameResult ? (
              <div className="soceng-chat">
                {/* Chat Header */}
                <div className="soceng-chat__header" style={{ paddingTop: '50px' }}>
                  <div className="soceng-chat__header-left">
                    <ArrowLeft size={18} className="soceng-chat__header-icon" />
                    <div className="soceng-chat__avatar">
                      <User size={16} color="#fff" />
                    </div>
                    <div className="soceng-chat__contact">
                      <span className="soceng-chat__name">+62 812-9988-7766</span>
                      <span className="soceng-chat__status">Online</span>
                    </div>
                  </div>
                  <div className="soceng-chat__header-right">
                    <Video size={16} className="soceng-chat__header-icon" />
                    <Phone size={16} className="soceng-chat__header-icon" />
                    <MoreVertical size={16} className="soceng-chat__header-icon" />
                  </div>
                </div>

                {/* Chat Body */}
                <div className="soceng-chat__body">
                  <div className="soceng-chat__date-badge">Hari ini</div>

                  {chatHistory.map((msg) => (
                    <div key={msg.id} className={`soceng-bubble soceng-bubble--${msg.sender}`}>
                      {msg.isApk ? (
                        <div className="soceng-file">
                          <div className="soceng-file__icon">
                            <Package size={20} color="#fff" />
                          </div>
                          <div className="soceng-file__info">
                            <span className="soceng-file__name">{msg.text}</span>
                            <span className="soceng-file__size">8.4 MB • APK</span>
                          </div>
                        </div>
                      ) : (
                        <span className="soceng-bubble__text">{msg.text}</span>
                      )}
                      <span className="soceng-bubble__time">09:42</span>
                    </div>
                  ))}

                  {isTyping && (
                    <div className="soceng-bubble soceng-bubble--scammer">
                      <div className="soceng-typing">
                        <span></span><span></span><span></span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Footer / Keyboard Area */}
                <div className="soceng-chat__footer">
                  {showOptions ? (
                    <div className="soceng-options">
                      <p className="soceng-options__title">Pilih balasanmu:</p>
                      <div className="soceng-options__list">
                        {DIALOGUE_TREE[currentNodeId]?.options.map((opt, i) => (
                          <button
                            key={i}
                            onClick={() => handleOptionClick(opt)}
                            className={`soceng-option-btn ${opt.action === 'win' ? 'soceng-option-btn--block' : ''}`}
                          >
                            {opt.text}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="soceng-chat__input-mock">
                      <span className="soceng-chat__placeholder">Ketik pesan...</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* ==== RESULT METRICS ==== */
              <div className="tfa-result" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                {gameResult === "win" ? (
                  <>
                    <div className="tfa-result__icon tfa-result__icon--success">
                      <CheckCircle2 size={32} />
                    </div>
                    <h3 className="tfa-result__title tfa-result__title--success">Ancaman Diblokir!</h3>
                    <p className="tfa-result__text">
                      Langkah yang teliti. Anda berhasil mengidentifikasi trik manipulasi penipu dan memblokir nomornya.
                    </p>
                    <div className="tfa-result__bonus" style={{ marginTop: '1rem', marginBottom: '2rem' }}>
                      <Zap size={13} />
                      <span>+350 XP + Bonus Waktu</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="tfa-result__icon tfa-result__icon--fail">
                      <XCircle size={32} />
                    </div>
                    <h3 className="tfa-result__title tfa-result__title--fail">Sistem Ter-Hack!</h3>
                    <p className="tfa-result__text">
                      {timeLeft <= 0 
                        ? "Waktu habis! Penipu berhasil memanfaatkan kepanikan Anda." 
                        : "Anda terjebak mengunduh file APK jahat! Ransomware telah mengambil alih data Anda."}
                    </p>
                  </>
                )}

                <button onClick={gameResult === "win" ? handleComplete : goToHub} className="tfa-result__btn">
                  <span>{gameResult === "win" ? "Lihat Hasil Quest" : "Kembali & Coba Lagi"}</span>
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
          <div className="pw-hardware__home-indicator"></div>
        </div>
      </div>
    </div>
  );
}
