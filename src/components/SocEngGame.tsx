"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import { ArrowLeft, Clock, Zap, CheckCircle2, XCircle, ChevronRight, Package, User, MoreVertical, Phone, Video, RefreshCw, AlertTriangle } from "lucide-react";
import { submitSocEngAttempt } from "@/lib/attempts/actions";
import { scoreSocEngAttempt } from "@/lib/scoring/socEng";
import type { SocEngChoice, SocEngScenarioContent } from "@/lib/scoring/types";
import { loadScenarioForGame } from "@/lib/scenarios/load";
import type { DifficultyTier } from "@/lib/scenarios/resolve";
import { useAnnouncer } from "@/lib/a11y/useAnnouncer";
import { useSfx } from "@/lib/audio/useSfx";
import MuteToggle from "./MuteToggle";
import DangerVignette from "./DangerVignette";

const GAME_KEY = "soceng-chat";

interface ChatMessage {
  id: string;
  sender: "scammer" | "player";
  text: string;
  isApk?: boolean;
}

export default function SocEngGame({ difficulty }: { difficulty: DifficultyTier }) {
  const { guestName, completeGame, goToHub, timeLeft, setTimeLeft } = useGame();

  const [scenario, setScenario] = useState<{ id: string; version: number; content: SocEngScenarioContent } | null>(null);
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
      const loaded = await loadScenarioForGame<SocEngScenarioContent>(GAME_KEY, difficulty);

      if (cancelled) return;

      if (!loaded) {
        setScenarioError("Gagal memuat skenario. Coba lagi.");
        setLoadingScenario(false);
        return;
      }

      setScenario({ id: loaded.id, version: loaded.version, content: loaded.content });
      setLoadingScenario(false);
    }

    loadScenario();
    return () => { cancelled = true; };
  }, [retryKey, difficulty]);

  const nodesById = new Map((scenario?.content.nodes ?? []).map((n) => [n.id, n]));

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string>("start");
  const [isTyping, setIsTyping] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [gameResult, setGameResult] = useState<"win" | "lose" | null>(null);
  const [resultBreakdown, setResultBreakdown] = useState<Awaited<ReturnType<typeof submitResult>>>(null);
  const choiceSequenceRef = useRef<SocEngChoice[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const timeWarningsFiredRef = useRef<Set<number>>(new Set());
  const { politeRef, assertiveRef, announce } = useAnnouncer();
  const { play, muted, toggleMuted } = useSfx();

  useEffect(() => {
    if (scenario) setCurrentNodeId(scenario.content.startNode);
  }, [scenario]);

  const substitute = (text: string) => text.replace(/\{\{guestName\}\}/g, guestName);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, isTyping, showOptions]);

  const submitResult = useCallback(
    async (choiceSequence: SocEngChoice[], remainingSeconds: number) => {
      if (!scenario || hasSubmittedRef.current) return null;
      hasSubmittedRef.current = true;

      const payload = { clientToken, scenarioId: scenario.id, choiceSequence, remainingSeconds };

      try {
        const result = await submitSocEngAttempt(payload);
        return result.score;
      } catch {
        setSaveError(true);
        return scoreSocEngAttempt(scenario.content, payload);
      }
    },
    [scenario, clientToken]
  );

  const handleComplete = useCallback(async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    const breakdown = await submitResult(choiceSequenceRef.current, timeLeft);
    completeGame(breakdown?.totalPoints ?? 0, breakdown?.xp ?? 0, breakdown ? breakdown.outcome === "win" : gameResult === "win");
  }, [submitResult, timeLeft, completeGame, gameResult]);

  // Global Time Loop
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

  // Handle timeout
  useEffect(() => {
    if (timeLeft <= 0 && !gameResult && scenario) {
      setGameResult("lose");
      play("lose");
      void submitResult(choiceSequenceRef.current, 0).then(setResultBreakdown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, gameResult, scenario]);

  // One-shot assertive timer warnings at the same thresholds the HUD color
  // already uses — edge-triggered so they never repeat per-second.
  useEffect(() => {
    for (const t of [30, 15]) {
      if (timeLeft === t && !timeWarningsFiredRef.current.has(t)) {
        timeWarningsFiredRef.current.add(t);
        play("tick");
        announce(`Waktu tersisa ${t} detik!`, "assertive");
      }
    }
  }, [timeLeft, announce, play]);

  // Move focus to the result heading — announces the outcome and puts a
  // screen reader user right before the "Lihat Hasil"/"Kembali" button.
  useEffect(() => {
    if (gameResult) resultHeadingRef.current?.focus();
  }, [gameResult]);

  // Handle entering a node
  useEffect(() => {
    if (!scenario) return;
    let isCancelled = false;
    const playNode = async () => {
      const node = nodesById.get(currentNodeId);
      if (!node) return;

      setShowOptions(false);

      if (node.messages.length > 0) {
        setIsTyping(true);
        for (const msg of node.messages) {
          await new Promise((r) => setTimeout(r, msg.delay));
          if (isCancelled) return;
          const text = substitute(msg.text);
          setChatHistory((prev) => [
            ...prev,
            { id: Math.random().toString(), sender: "scammer", text, isApk: msg.isApk }
          ]);
          announce(msg.isApk ? `File terkirim: ${text}` : text, "polite");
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
  }, [currentNodeId, scenario]);

  const handleOptionClick = (optionIndex: number) => {
    const node = nodesById.get(currentNodeId);
    const option = node?.options[optionIndex];
    if (!option) return;

    setShowOptions(false);
    choiceSequenceRef.current = [...choiceSequenceRef.current, { atNode: currentNodeId, chosenOptionIndex: optionIndex }];

    setChatHistory((prev) => [
      ...prev,
      { id: Math.random().toString(), sender: "player", text: option.text }
    ]);

    if (option.action === "lose") {
      setTimeout(() => { setGameResult("lose"); play("lose"); }, 1000);
      // Persist the loss in the background too (not just timeouts) so every
      // playthrough — win or lose — contributes to the competency history.
      void submitResult(choiceSequenceRef.current, timeLeft).then(setResultBreakdown);
    } else if (option.action === "win") {
      setTimeout(() => { setGameResult("win"); play("win"); }, 1000);
    } else {
      setTimeout(() => setCurrentNodeId(option.nextNode), 500);
    }
  };

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 30 ? "#4ade80" : timeLeft > 15 ? "#eab308" : "#ef4444";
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

  if (scenarioError || !scenario) {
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

  const currentOptions = nodesById.get(currentNodeId)?.options ?? [];

  return (
    <div className="tfa-root">
      <div ref={politeRef} aria-live="polite" role="status" className="sr-only" />
      <div ref={assertiveRef} aria-live="assertive" role="alert" className="sr-only" />
      <DangerVignette active={isCritical} />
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
          <div
            className={`tfa-hud__timer ${isCritical ? "game-hud__timer--critical" : ""}`}
            style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}
          >
            <Clock size={12} style={{ color: timerColor }} />
            <span style={{ color: timerColor }}>{minutes}:{seconds}</span>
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
                        {currentOptions.map((opt, i) => (
                          <button
                            key={i}
                            onClick={() => handleOptionClick(i)}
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
                    <h3 ref={resultHeadingRef} tabIndex={-1} className="tfa-result__title tfa-result__title--success outline-none">Ancaman Diblokir!</h3>
                    <p className="tfa-result__text">
                      Langkah yang teliti. Anda berhasil mengidentifikasi trik manipulasi penipu dan memblokir nomornya.
                    </p>
                    <div className="tfa-result__bonus" style={{ marginTop: '1rem', marginBottom: '2rem' }}>
                      <Zap size={13} />
                      <span>+{scenario.content.winPoints} XP + Bonus Waktu</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="tfa-result__icon tfa-result__icon--fail">
                      <XCircle size={32} />
                    </div>
                    <h3 ref={resultHeadingRef} tabIndex={-1} className="tfa-result__title tfa-result__title--fail outline-none">Sistem Ter-Hack!</h3>
                    <p className="tfa-result__text">
                      {timeLeft <= 0
                        ? "Waktu habis! Penipu berhasil memanfaatkan kepanikan Anda."
                        : "Anda terjebak mengunduh file APK jahat! Ransomware telah mengambil alih data Anda."}
                    </p>
                  </>
                )}

                <button
                  onClick={() => {
                    if (gameResult === "win") {
                      void handleComplete();
                    } else {
                      completeGame(resultBreakdown?.totalPoints ?? 0, resultBreakdown?.xp ?? 0, false);
                    }
                  }}
                  className="tfa-result__btn"
                >
                  <span>Lihat Hasil Quest</span>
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
