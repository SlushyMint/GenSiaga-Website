"use client";

import { useGame } from "@/context/GameContext";
import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import FeedbackPopup, { FEEDBACK_CARD_TOTAL_MS } from "./FeedbackPopup";
import DangerVignette from "./DangerVignette";
import { submitPhishingNetAttempt } from "@/lib/attempts/actions";
import { scorePhishingNetAttempt, DEFAULT_HINT_PENALTY } from "@/lib/scoring/phishingNet";
import type { PhishingScenarioContent, PhishingWarningSign } from "@/lib/scoring/types";
import { loadScenarioForGame } from "@/lib/scenarios/load";
import type { DifficultyTier } from "@/lib/scenarios/resolve";
import { parseBodyLine } from "@/lib/scenarios/parseBodyLine";
import { useAnnouncer } from "@/lib/a11y/useAnnouncer";
import { useSfx } from "@/lib/audio/useSfx";
import MuteToggle from "./MuteToggle";
import {
  ArrowLeft, Star, Trash2, Archive, Clock, AlertTriangle,
  MoreVertical, Paperclip, Reply, Forward, Search,
  Inbox, Send, FileText, Tag, ChevronDown, RefreshCw, Settings,
  Menu, Pencil, CheckCircle2, Zap, Skull, Lightbulb
} from "lucide-react";

const GAME_KEY = "phishing-net";

// Positionally embedded in the reader body's fixed layout below — every
// scenario variant must include exactly these 5. Any other tagged sign
// (e.g. a privacy_awareness one) renders generically, see `extraSigns`.
const CORE_FLAG_IDS = ["domain", "greeting", "urgency", "grammar", "link"];

interface Popup { flag: PhishingWarningSign; isCorrect: boolean; }

interface Floater { key: number; x: number; y: number; text: string; kind: "gain" | "loss"; }

type RoundEnd = "win" | "hacked" | "timeout";

/* ─── Sidebar inbox dressing (cosmetic only — not scored, stays local) ─── */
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

const FLAG_LABELS: Record<string, string> = {
  domain: "Domain palsu",
  urgency: "Ancaman waktu",
  link: "Link shortener",
  greeting: "Sapaan generik",
  grammar: "Tata bahasa",
  data_request: "Permintaan data sensitif",
};

const EMPTY_NARRATIVE = {
  senderName: "",
  senderInitial: "?",
  subject: "",
  dateLabel: "",
  bodyIntroLines: [] as string[],
  afterGrammarText: "",
  ctaText: "",
  disclaimerText: "",
  signatureLines: [] as string[],
};

export default function PhishingGame({ difficulty }: { difficulty: DifficultyTier }) {
  const { guestName, score, xp, foundFlags, flagFound, deductPoints, setLastAttempt, completeGame, goToHub, timeLeft, setTimeLeft } = useGame();
  const [popup, setPopup] = useState<Popup | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState("phishing");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showMobileList, setShowMobileList] = useState(false);
  const [failReason, setFailReason] = useState<"hacked" | "timeout" | null>(null);
  const [failBreakdown, setFailBreakdown] = useState<Awaited<ReturnType<typeof submitResult>>>(null);
  // ── Decoys / hints / confidence ──
  const [wrongClicks, setWrongClicks] = useState<string[]>([]);
  const wrongClicksRef = useRef<string[]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);
  const hintsUsedRef = useRef(0);
  const [wrongShake, setWrongShake] = useState(false);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const floaterKeyRef = useRef(0);
  // Which end the round reached; non-null renders the confidence prompt.
  const [confidencePrompt, setConfidencePrompt] = useState<RoundEnd | null>(null);
  // Response time frozen at the moment the round actually ended, so time
  // spent reading the last card / answering the confidence prompt doesn't
  // eat the time bonus.
  const responseTimeMsRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const failHeadingRef = useRef<HTMLHeadingElement>(null);
  const timeWarningsFiredRef = useRef<Set<number>>(new Set());
  const { politeRef, assertiveRef, announce } = useAnnouncer();
  const { play, muted, toggleMuted } = useSfx();

  // ── Scenario content: fetched from the versioned `scenarios` table
  // instead of hardcoded, so this scenario can be edited/versioned without
  // a code change. Guests can read it too (public RLS read policy). A game
  // can now have several interchangeable variants/tiers — see
  // lib/scenarios/resolve.ts.
  const [scenario, setScenario] = useState<{ id: string; version: number; content: PhishingScenarioContent } | null>(null);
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
      const loaded = await loadScenarioForGame<PhishingScenarioContent>(GAME_KEY, difficulty);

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

  const warningSigns = scenario?.content.warningSigns ?? [];
  const narrative = scenario?.content.narrative ?? EMPTY_NARRATIVE;
  const getSign = (id: string): PhishingWarningSign =>
    warningSigns.find((w) => w.id === id) ?? { id, label: id, explanation: "", points: 0 };
  // Any sign beyond the 5 core, positionally-embedded ones (e.g. a
  // privacy_awareness ask) renders generically after the CTA.
  const extraSigns = warningSigns.filter((w) => !CORE_FLAG_IDS.includes(w.id));

  const totalCorrectFlags = warningSigns.length;
  const foundCorrect = foundFlags.filter((id) => warningSigns.some((w) => w.id === id));
  const progress = totalCorrectFlags > 0 ? (foundCorrect.length / totalCorrectFlags) * 100 : 0;

  // Scores authoritatively server-side and persists the attempt (if logged
  // in). Falls back to the same deterministic pure function client-side if
  // the network/save fails, so the learner always gets a result — the core
  // loop degrades gracefully instead of dead-ending.
  const submitResult = useCallback(
    async (trapTriggered: boolean, finalSelected: string[], confidenceLevel: number | null) => {
      if (!scenario || hasSubmittedRef.current) return null;
      hasSubmittedRef.current = true;

      const payload = {
        clientToken,
        scenarioId: scenario.id,
        selectedIndicatorIds: finalSelected,
        trapTriggered,
        responseTimeMs: responseTimeMsRef.current ?? Date.now() - startTimeRef.current,
        hintsUsed: hintsUsedRef.current,
        ...(confidenceLevel !== null ? { confidenceLevel } : {}),
      };

      try {
        const result = await submitPhishingNetAttempt(payload);
        return result.score;
      } catch {
        setSaveError(true);
        return scorePhishingNetAttempt(scenario.content, payload);
      }
    },
    [scenario, clientToken]
  );

  // Every end path (win / trap / timeout) funnels here: freeze the clock and
  // the response time, then ask for confidence BEFORE submitting — attempts
  // are immutable rows (no UPDATE policy), so the rating can't be attached
  // after the fact.
  const openConfidencePrompt = useCallback((end: RoundEnd) => {
    if (timerRef.current) clearInterval(timerRef.current);
    responseTimeMsRef.current ??= Date.now() - startTimeRef.current;
    setConfidencePrompt(end);
  }, []);

  const handleConfidenceAnswer = useCallback(
    async (level: number | null) => {
      const end = confidencePrompt;
      setConfidencePrompt(null);
      if (!end) return;

      const selected = [...foundFlags, ...wrongClicksRef.current];
      const breakdown = await submitResult(end === "hacked", selected, level);

      // Hand the results screen just enough to fetch a debrief; the
      // explanation text itself is re-read server-side from the scenario.
      if (scenario && breakdown) {
        setLastAttempt({ scenarioId: scenario.id, missedIndicatorIds: breakdown.missedIndicatorIds });
      }

      if (end === "win") {
        completeGame(breakdown?.totalPoints ?? score, breakdown?.xp ?? xp);
      } else {
        setFailBreakdown(breakdown);
        setFailReason(end);
      }
    },
    [confidencePrompt, foundFlags, submitResult, completeGame, score, xp, scenario, setLastAttempt]
  );

  useEffect(() => {
    if (totalCorrectFlags > 0 && foundCorrect.length === totalCorrectFlags && !gameOver) {
      setGameOver(true);
      play("win");
      responseTimeMsRef.current = Date.now() - startTimeRef.current;
      // Let the final explanation card play out before asking for
      // confidence — the learner should get to read the last one.
      setTimeout(() => openConfidencePrompt("win"), FEEDBACK_CARD_TOTAL_MS + 200);
    }
  }, [foundCorrect.length, totalCorrectFlags, gameOver, openConfidencePrompt, play]);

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

  useEffect(() => {
    if (timeLeft === 0 && foundCorrect.length < totalCorrectFlags && !failReason && !confidencePrompt && !hasSubmittedRef.current && scenario) {
      play("lose");
      openConfidencePrompt("timeout");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, foundCorrect.length, totalCorrectFlags, failReason, confidencePrompt, scenario]);

  // One-shot assertive timer warnings at the same thresholds the HUD color
  // already uses — edge-triggered via a ref so they never repeat per-second.
  useEffect(() => {
    for (const t of [30, 10]) {
      if (timeLeft === t && !timeWarningsFiredRef.current.has(t)) {
        timeWarningsFiredRef.current.add(t);
        play("tick");
        announce(`Waktu tersisa ${t} detik!`, "assertive");
      }
    }
  }, [timeLeft, announce, play]);

  // Escape closes the mobile sidebar and returns focus to the toggle button.
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  // Move focus to the fail-screen heading when it mounts — the whole tree
  // swaps out from under whatever had focus, so this both announces the
  // transition to screen readers and continues tab order sensibly.
  useEffect(() => {
    if (failReason) failHeadingRef.current?.focus();
  }, [failReason]);

  // Renders one piece of scenario copy, turning any [[d:id]]...[[/]] marker
  // into a clickable decoy styled exactly like a real flag. Used for the
  // body, the disclaimer and the signature so decoys are spread across the
  // whole email — the more surface, the less hovering tells you.
  const renderCopy = (line: string, keyPrefix: string) =>
    parseBodyLine(line).map((seg, j) =>
      seg.kind === "text" ? (
        <span key={`${keyPrefix}-${j}`}>{seg.text}</span>
      ) : (
        <button
          key={`${keyPrefix}-${j}`}
          id={`decoy-${seg.decoyId}`}
          onClick={(e) => handleDecoyClick(seg.decoyId, e)}
          className={`gmail-reader__flag-btn gmail-reader__flag-inline ${wrongClicks.includes(seg.decoyId) ? "gmail-reader__flag-btn--wrong" : ""}`}
        >
          {seg.text}
        </button>
      )
    );

  const spawnFloater = (e: React.MouseEvent, text: string, kind: Floater["kind"]) => {
    const key = ++floaterKeyRef.current;
    setFloaters((prev) => [...prev, { key, x: e.clientX, y: e.clientY, text, kind }]);
    setTimeout(() => setFloaters((prev) => prev.filter((f) => f.key !== key)), 1100);
  };

  const handleFlagClick = (flag: PhishingWarningSign, e: React.MouseEvent) => {
    if (foundFlags.includes(flag.id) || confidencePrompt) return;
    play("correct");
    flagFound(flag.id, flag.points);
    spawnFloater(e, `+${flag.points}`, "gain");
    setPopup({ flag, isCorrect: true });
  };

  // Wrong click: a decoy looked suspicious but is actually normal. Costs
  // points, shakes the reader, and the red card explains why it's fine —
  // a mistake still teaches instead of only punishing.
  const handleDecoyClick = (decoyId: string, e: React.MouseEvent) => {
    const decoy = scenario?.content.decoys?.find((d) => d.id === decoyId);
    if (!decoy || wrongClicksRef.current.includes(decoy.id) || confidencePrompt) return;
    wrongClicksRef.current = [...wrongClicksRef.current, decoy.id];
    setWrongClicks(wrongClicksRef.current);
    play("wrong");
    deductPoints(decoy.penalty);
    spawnFloater(e, `-${decoy.penalty}`, "loss");
    setWrongShake(true);
    setPopup({
      flag: { id: decoy.id, label: decoy.label, explanation: decoy.explanation, points: 0 },
      isCorrect: false,
    });
  };

  // A hint scrolls to one still-unfound flag and glows it briefly — real
  // help, paid for with points (the scorer charges per hintsUsed).
  const hintPenalty = scenario?.content.hintPenalty ?? DEFAULT_HINT_PENALTY;
  const handleHint = () => {
    if (confidencePrompt || gameOver || failReason) return;
    const unfound = warningSigns.find((w) => !foundFlags.includes(w.id));
    if (!unfound) return;
    hintsUsedRef.current += 1;
    setHintsUsed(hintsUsedRef.current);
    deductPoints(hintPenalty);
    play("tick");
    announce(`Petunjuk: perhatikan bagian ${FLAG_LABELS[unfound.id] ?? unfound.id}`, "polite");
    const el = document.getElementById(`flag-${unfound.id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("hint-glow");
      setTimeout(() => el.classList.remove("hint-glow"), 2600);
    }
  };

  const handleTrapClick = () => {
    if (foundFlags.includes("link") || confidencePrompt) return;
    play("wrong");
    openConfidencePrompt("hacked");
  };

  const closePopup = () => setPopup(null);

  // Clear the shake once it has played so the next wrong click re-triggers it.
  useEffect(() => {
    if (!wrongShake) return;
    const t = setTimeout(() => setWrongShake(false), 500);
    return () => clearTimeout(t);
  }, [wrongShake]);

  const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const seconds = String(timeLeft % 60).padStart(2, "0");
  const timerColor = timeLeft > 30 ? "#4ade80" : timeLeft > 10 ? "#eab308" : "#ef4444";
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

  if (scenarioError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-black/95 p-6 text-center gap-4">
        <AlertTriangle size={32} className="text-red-400" />
        <p className="text-red-300 text-sm">{scenarioError}</p>
        <button
          onClick={() => setRetryKey((k) => k + 1)}
          className="px-5 py-2.5 rounded-full border border-zinc-700 text-zinc-300 hover:border-zinc-500 transition-colors text-sm"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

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

        <h1
          ref={failHeadingRef}
          tabIndex={-1}
          className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-red-400 to-red-700 mb-6 tracking-tighter relative z-10 uppercase outline-none"
          style={{ textShadow: "0 4px 20px rgba(239,68,68,0.5)" }}
        >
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
          onClick={() => completeGame(failBreakdown?.totalPoints ?? score, failBreakdown?.xp ?? xp, false)}
          className="relative z-10 px-8 py-4 bg-red-950/60 text-red-400 hover:text-red-300 hover:bg-red-900/80 font-bold text-lg rounded-full border border-red-500/50 hover:border-red-400 transition-all shadow-[0_0_20px_rgba(239,68,68,0.3)] hover:shadow-[0_0_30px_rgba(239,68,68,0.6)] flex items-center gap-2"
        >
          <ArrowLeft size={20} /> Lihat Hasil
        </button>
      </div>
    );
  }

  return (
    <div className="gmail-root">
      <div ref={politeRef} aria-live="polite" role="status" className="sr-only" />
      <div ref={assertiveRef} aria-live="assertive" role="alert" className="sr-only" />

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
          <div
            className={`gmail-hud__timer ${isCritical ? "game-hud__timer--critical" : ""}`}
            style={{ borderColor: `${timerColor}40`, background: `${timerColor}0a` }}
          >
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

          <MuteToggle muted={muted} onToggle={toggleMuted} className="game-hud__mute" />
        </div>
      </div>

      {/* ── Mission Brief ── */}
      <div className="gmail-mission">
        <AlertTriangle size={13} className="gmail-mission__icon" />
        <p className="gmail-mission__text">
          <strong>Misi:</strong> Temukan <strong className="gmail-mission__highlight">{totalCorrectFlags} red flags</strong> tersembunyi di email mencurigakan dalam inbox kamu!
        </p>
        <div className="gmail-mission__flags">
          {warningSigns.map((flag) => {
            const found = foundFlags.includes(flag.id);
            return (
              <div key={flag.id} className={`gmail-mission__flag-chip ${found ? "gmail-mission__flag-chip--found" : ""}`}>
                {found ? <CheckCircle2 size={10} /> : <span className="gmail-mission__flag-dot" />}
                <span>{FLAG_LABELS[flag.id] ?? flag.id}</span>
                {found && <span className="gmail-mission__flag-pts">+{flag.points}</span>}
              </div>
            );
          })}
          <button
            type="button"
            className="gmail-mission__hint-btn"
            onClick={handleHint}
            disabled={foundCorrect.length >= totalCorrectFlags}
            title={`Tunjukkan satu red flag (-${hintPenalty} poin)`}
          >
            <Lightbulb size={11} />
            <span>Petunjuk (-{hintPenalty})</span>
            {hintsUsed > 0 && <span className="gmail-mission__hint-count">×{hintsUsed}</span>}
          </button>
        </div>
      </div>

      {saveError && (
        <div className="gmail-mission" style={{ borderTop: "none", paddingTop: 0 }}>
          <p className="gmail-mission__text" style={{ color: "#eab308" }}>
            Hasil belum tersimpan ke akunmu (gangguan jaringan) — progres tetap berjalan secara lokal.
          </p>
        </div>
      )}

      {/* ── Gmail UI Container ── */}
      <div className="gmail-container">

        {/* ── Gmail Header Bar ── */}
        <div className="gmail-topbar">
          <div className="gmail-topbar__left">
            <button ref={menuBtnRef} className="gmail-topbar__menu" onClick={() => setSidebarOpen(!sidebarOpen)}>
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
          {sidebarOpen && (
            <button
              type="button"
              aria-label="Tutup menu"
              className="gmail-sidebar__overlay"
              onClick={() => {
                setSidebarOpen(false);
                menuBtnRef.current?.focus();
              }}
            />
          )}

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
              <div className={`gmail-reader ${showMobileList ? "gmail-reader--hidden-mobile" : ""} ${wrongShake ? "game-shake" : ""}`}>

                {/* Mobile back button */}
                <button className="gmail-reader__mobile-back" onClick={() => setShowMobileList(true)}>
                  <ArrowLeft size={18} />
                </button>

                {selectedEmail === "phishing" ? (
                  <div className="gmail-reader__inner">
                    {/* Subject */}
                    <div className="gmail-reader__subject-row">
                      <h2 className="gmail-reader__subject">
                        {narrative.subject}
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
                        {narrative.senderInitial}
                      </div>
                      <div className="gmail-reader__sender-info">
                        <div className="gmail-reader__sender-row">
                          <span className="gmail-reader__sender-name">{narrative.senderName}</span>
                          <button
                            id="flag-domain"
                            onClick={(e) => handleFlagClick(getSign("domain"), e)}
                            className={`gmail-reader__flag-btn gmail-reader__flag-email ${foundFlags.includes("domain") ? "gmail-reader__flag-btn--found" : ""}`}
                          >
                            &lt;{getSign("domain").label}&gt;
                          </button>
                        </div>
                        <div className="gmail-reader__sender-to">
                          kepada saya <ChevronDown size={12} />
                        </div>
                      </div>
                      <div className="gmail-reader__date">{narrative.dateLabel}</div>
                    </div>

                    {/* Email Body */}
                    <div className="gmail-reader__body">
                      <p>
                        <button
                          id="flag-greeting"
                          onClick={(e) => handleFlagClick(getSign("greeting"), e)}
                          className={`gmail-reader__flag-btn gmail-reader__flag-inline ${foundFlags.includes("greeting") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {getSign("greeting").label}
                        </button>,
                      </p>

                      {/* Body lines may embed [[d:id]]...[[/]] decoy markers —
                          innocent phrases rendered *identically* to real flags,
                          so hover/cursor no longer give the answers away. */}
                      {narrative.bodyIntroLines.map((line, i) => (
                        <p key={i}>{renderCopy(line, `body-${i}`)}</p>
                      ))}

                      {/* Urgency warning box */}
                      <div className="gmail-reader__warning-box">
                        <AlertTriangle size={16} className="gmail-reader__warning-icon" />
                        <button
                          id="flag-urgency"
                          onClick={(e) => handleFlagClick(getSign("urgency"), e)}
                          className={`gmail-reader__flag-btn gmail-reader__flag-urgency ${foundFlags.includes("urgency") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {getSign("urgency").label}
                        </button>
                      </div>

                      <p>
                        <button
                          id="flag-grammar"
                          onClick={(e) => handleFlagClick(getSign("grammar"), e)}
                          className={`gmail-reader__flag-btn gmail-reader__flag-inline ${foundFlags.includes("grammar") ? "gmail-reader__flag-btn--found" : ""}`}
                        >
                          {getSign("grammar").label}
                        </button>{" "}
                        {narrative.afterGrammarText}
                      </p>

                      {/* Fake CTA button */}
                      <div className="gmail-reader__cta-wrapper flex flex-col items-start gap-2 mt-4">
                        <button
                          onClick={handleTrapClick}
                          className={`gmail-reader__cta-btn ${foundFlags.includes("link") ? "bg-green-500/10 text-green-500 border-green-500/30 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700 text-white shadow-md"} px-5 py-2.5 rounded-md font-medium transition-all`}
                        >
                          {foundFlags.includes("link") ? "✓ Link Phishing Terditeksi" : narrative.ctaText}
                        </button>

                        <button
                          id="flag-link"
                          onClick={(e) => handleFlagClick(getSign("link"), e)}
                          className={`text-sm bg-transparent border-none p-0 cursor-pointer transition-colors ${foundFlags.includes("link") ? "text-green-400 line-through decoration-green-400/50" : "text-blue-500 hover:text-blue-400 hover:underline"}`}
                          title="Klik untuk menandai indikasi phishing ini"
                        >
                          {getSign("link").label}
                        </button>
                      </div>

                      {/* Any sign beyond the 5 core ones (e.g. a privacy_awareness
                          data request) renders here generically. */}
                      {extraSigns.map((sign) => (
                        <div key={sign.id} className="gmail-reader__warning-box">
                          <AlertTriangle size={16} className="gmail-reader__warning-icon" />
                          <button
                            id={`flag-${sign.id}`}
                            onClick={(e) => handleFlagClick(sign, e)}
                            className={`gmail-reader__flag-btn gmail-reader__flag-urgency ${foundFlags.includes(sign.id) ? "gmail-reader__flag-btn--found" : ""}`}
                          >
                            {sign.label}
                          </button>
                        </div>
                      ))}

                      <p className="gmail-reader__disclaimer">
                        {renderCopy(narrative.disclaimerText, "disclaimer")}
                      </p>

                      {/* Signature */}
                      <div className="gmail-reader__signature">
                        <p>Hormat kami,</p>
                        <p><strong>{narrative.senderName}</strong></p>
                        {narrative.signatureLines.slice(0, -1).map((line, i) => (
                          <p key={i} className="gmail-reader__signature-detail">{renderCopy(line, `sig-${i}`)}</p>
                        ))}
                        {narrative.signatureLines.length > 0 && (
                          <p className="gmail-reader__signature-small">
                            {renderCopy(narrative.signatureLines[narrative.signatureLines.length - 1], "sig-last")}
                          </p>
                        )}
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

      <DangerVignette active={isCritical} />

      {/* Floating +/- point feedback anchored to the click position. */}
      {floaters.map((f) => (
        <span
          key={f.key}
          className={`point-floater ${f.kind === "gain" ? "point-floater--gain" : "point-floater--loss"}`}
          style={{ left: f.x, top: f.y }}
          aria-hidden="true"
        >
          {f.text}
        </span>
      ))}

      {/* Non-blocking explanation card — keyed so finding a second flag
          replays the entrance animation instead of silently swapping text. */}
      {popup && (
        <FeedbackPopup key={popup.flag.id} flag={popup.flag} isCorrect={popup.isCorrect} onClose={closePopup} />
      )}

      {/* Confidence prompt — the one overlay allowed to block, because the
          round is already over. Collected BEFORE submit: attempt rows are
          immutable, so the rating can't be attached afterwards. */}
      {confidencePrompt && (
        <div className="confidence-overlay">
          <div className="confidence-card" role="dialog" aria-modal="true" aria-labelledby="confidence-title">
            <h3 id="confidence-title" className="confidence-card__title">
              Seberapa yakin kamu dengan jawabanmu?
            </h3>
            <p className="confidence-card__subtitle">
              Jawabanmu membantu mengukur kesadaranmu — bukan bagian dari skor.
            </p>
            <div className="confidence-card__scale">
              {[1, 2, 3, 4, 5].map((level) => (
                <button key={level} type="button" className="confidence-card__level" onClick={() => void handleConfidenceAnswer(level)}>
                  {level}
                </button>
              ))}
            </div>
            <div className="confidence-card__labels">
              <span>Tidak yakin</span>
              <span>Sangat yakin</span>
            </div>
            <button type="button" className="confidence-card__skip" onClick={() => void handleConfidenceAnswer(null)}>
              Lewati
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
