"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Sparkles, Info } from "lucide-react";

interface RedFlag {
  id: string;
  label: string;
  explanation: string;
  points: number;
  type: "correct" | "decoy";
}

interface Props {
  flag: RedFlag;
  isCorrect: boolean;
  onClose: () => void;
}

export default function FeedbackPopup({ flag, isCorrect, onClose }: Props) {
  const [visible, setVisible] = useState(false);
  const [countdown, setCountdown] = useState(4);

  useEffect(() => {
    setVisible(true);

    const countInterval = setInterval(() => {
      setCountdown((c) => (c > 1 ? c - 1 : 1));
    }, 1000);

    const t = setTimeout(() => {
      setVisible(false);
      setTimeout(onClose, 300);
    }, 4000);

    return () => {
      clearTimeout(t);
      clearInterval(countInterval);
    };
  }, [onClose]);

  const accent = isCorrect ? "#4ADE80" : "#ef4444";
  const accentDim = isCorrect ? "rgba(74,222,128,0.10)" : "rgba(239,68,68,0.10)";
  const accentBorder = isCorrect ? "rgba(74,222,128,0.25)" : "rgba(239,68,68,0.25)";
  const bg = isCorrect ? "rgba(8,18,10,0.97)" : "rgba(18,8,8,0.97)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(6px)" }}
    >
      <div
        onClick={onClose}
        className="w-full max-w-md rounded-2xl cursor-pointer overflow-hidden"
        style={{
          background: bg,
          border: `1px solid ${accentBorder}`,
          boxShadow: `0 0 60px ${accentDim}, 0 25px 60px rgba(0,0,0,0.8)`,
          transform: visible ? "scale(1) translateY(0)" : "scale(0.95) translateY(12px)",
          opacity: visible ? 1 : 0,
          transition: "all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
        }}
      >
        {/* ── Header ── */}
        <div
          className="flex items-center gap-3 px-5 py-4"
          style={{ borderBottom: `1px solid ${accentBorder}`, background: accentDim }}
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: accentDim, border: `1px solid ${accentBorder}` }}
          >
            {isCorrect
              ? <CheckCircle2 size={20} style={{ color: accent }} />
              : <XCircle size={20} style={{ color: accent }} />
            }
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-base leading-tight" style={{ color: accent }}>
              {isCorrect ? "Red Flag Ditemukan!" : "Bukan Red Flag"}
            </h3>
            {isCorrect && (
              <div className="flex items-center gap-1 mt-0.5">
                <Sparkles size={11} style={{ color: accent }} />
                <span className="text-xs font-semibold" style={{ color: `${accent}cc` }}>
                  +{flag.points} poin
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ── Explanation ── */}
        <div className="px-5 py-4">
          <div
            className="flex gap-3 rounded-xl p-4"
            style={{ background: accentDim, border: `1px solid ${accentBorder}` }}
          >
            <Info size={16} className="flex-shrink-0 mt-0.5" style={{ color: `${accent}cc` }} />
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.85)" }}>
              {flag.explanation}
            </p>
          </div>
        </div>

        {/* ── Footer ── */}
        <div
          className="px-5 py-2.5 flex items-center justify-between"
          style={{ borderTop: `1px solid ${accentBorder}` }}
        >
          <span className="text-[0.65rem]" style={{ color: "rgba(255,255,255,0.25)" }}>
            Klik untuk tutup
          </span>
          <span className="text-[0.65rem]" style={{ color: "rgba(255,255,255,0.25)" }}>
            Auto-dismiss {countdown} detik
          </span>
        </div>
      </div>
    </div>
  );
}
