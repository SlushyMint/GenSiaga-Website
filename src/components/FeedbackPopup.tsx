"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle, Sparkles, Info, X } from "lucide-react";
import type { PhishingWarningSign } from "@/lib/scoring/types";

/**
 * How long the card stays up. Exported because PhishingGame's win path waits
 * for the final card to finish before swapping in the results screen — the
 * two must not drift apart.
 */
export const FEEDBACK_CARD_MS = 5000;
const EXIT_MS = 300;
export const FEEDBACK_CARD_TOTAL_MS = FEEDBACK_CARD_MS + EXIT_MS;

interface Props {
  flag: PhishingWarningSign;
  isCorrect: boolean;
  onClose: () => void;
}

/**
 * A passive, bottom-right explanation card — deliberately NOT a modal.
 *
 * This used to be a full-screen `fixed inset-0` dialog with a backdrop and a
 * focus trap, which froze the game for 4s on every red flag found: you
 * couldn't flag a second indicator, or even reach the HUD, until it cleared.
 * Since the card no longer blocks anything, it must not steal focus either —
 * a screen reader hears it via `aria-live` instead, and keyboard focus stays
 * wherever the player left it.
 */
export default function FeedbackPopup({ flag, isCorrect, onClose }: Props) {
  const [visible, setVisible] = useState(false);
  // Latest-ref pattern: the dismiss timers below are set up once on mount,
  // but must call whatever `onClose` is current when they actually fire.
  const closeRef = useRef<() => void>(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));

    const dismiss = setTimeout(() => {
      setVisible(false);
      setTimeout(() => closeRef.current(), EXIT_MS);
    }, FEEDBACK_CARD_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(dismiss);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const accent = isCorrect ? "#4ADE80" : "#ef4444";
  const accentDim = isCorrect ? "rgba(74,222,128,0.10)" : "rgba(239,68,68,0.10)";
  const accentBorder = isCorrect ? "rgba(74,222,128,0.25)" : "rgba(239,68,68,0.25)";
  const bg = isCorrect ? "rgba(8,18,10,0.97)" : "rgba(18,8,8,0.97)";

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onClose}
      className="feedback-card"
      style={{
        background: bg,
        border: `1px solid ${accentBorder}`,
        boxShadow: `0 0 40px ${accentDim}, 0 18px 44px rgba(0,0,0,0.7)`,
        transform: visible ? "translateY(0)" : "translateY(14px)",
        opacity: visible ? 1 : 0,
      }}
    >
      {/* ── Header ── */}
      <div
        className="flex items-center gap-3 px-4 py-3"
        style={{ borderBottom: `1px solid ${accentBorder}`, background: accentDim }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ background: accentDim, border: `1px solid ${accentBorder}` }}
        >
          {isCorrect ? (
            <CheckCircle2 size={17} style={{ color: accent }} />
          ) : (
            <XCircle size={17} style={{ color: accent }} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-sm leading-tight" style={{ color: accent }}>
            {isCorrect ? "Red Flag Ditemukan!" : "Bukan Red Flag"}
          </h3>
          {isCorrect && (
            <div className="flex items-center gap-1 mt-0.5">
              <Sparkles size={10} style={{ color: accent }} />
              <span className="text-xs font-semibold" style={{ color: `${accent}cc` }}>
                +{flag.points} poin
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label="Tutup notifikasi"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="feedback-card__close"
          style={{ background: accentDim, border: `1px solid ${accentBorder}`, color: accent }}
        >
          <X size={14} />
        </button>
      </div>

      {/* ── Explanation ── */}
      <div className="px-4 py-3">
        <div
          className="flex gap-2.5 rounded-xl p-3"
          style={{ background: accentDim, border: `1px solid ${accentBorder}` }}
        >
          <Info size={15} className="flex-shrink-0 mt-0.5" style={{ color: `${accent}cc` }} />
          <p className="text-[0.8rem] leading-relaxed" style={{ color: "rgba(255,255,255,0.85)" }}>
            {flag.explanation}
          </p>
        </div>
      </div>
    </div>
  );
}
