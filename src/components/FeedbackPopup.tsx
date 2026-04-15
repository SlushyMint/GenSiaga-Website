"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Sparkles } from "lucide-react";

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

  useEffect(() => {
    setVisible(true);
    const t = setTimeout(() => {
      setVisible(false);
      setTimeout(onClose, 300);
    }, 4000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}>
      <div
        onClick={onClose}
        className="max-w-md w-full rounded-2xl p-6 cursor-pointer"
        style={{
          background: isCorrect ? "rgba(10,20,12,0.95)" : "rgba(20,10,10,0.95)",
          border: `1px solid ${isCorrect ? "rgba(74,222,128,0.3)" : "rgba(239,68,68,0.3)"}`,
          boxShadow: `0 0 60px ${isCorrect ? "rgba(74,222,128,0.15)" : "rgba(239,68,68,0.15)"}, 0 25px 60px rgba(0,0,0,0.7)`,
          transform: visible ? "scale(1) translateY(0)" : "scale(0.95) translateY(10px)",
          opacity: visible ? 1 : 0,
          transition: "all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
        }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          {isCorrect ? (
            <div className="w-10 h-10 rounded-full flex items-center justify-center flex-none"
              style={{ background: "rgba(74,222,128,0.15)", border: "1px solid rgba(74,222,128,0.3)" }}>
              <CheckCircle2 size={20} className="text-[#4ADE80]" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-full flex items-center justify-center flex-none"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)" }}>
              <XCircle size={20} className="text-[#ef4444]" />
            </div>
          )}
          <div>
            <h3 className="font-bold text-base" style={{ color: isCorrect ? "#4ADE80" : "#ef4444" }}>
              {isCorrect ? "Red Flag Ditemukan!" : "Bukan Red Flag"}
            </h3>
            {isCorrect && (
              <div className="flex items-center gap-1 mt-0.5">
                <Sparkles size={11} className="text-[#4ADE80]" />
                <span className="text-xs font-semibold text-[#4ADE80]/80">+{flag.points} poin</span>
              </div>
            )}
          </div>
        </div>

        {/* Explanation */}
        <p className="text-sm leading-relaxed text-white/60 mb-4">
          {flag.explanation}
        </p>

        {/* Dismiss hint */}
        <p className="text-[0.65rem] text-white/20 text-center">
          Klik untuk tutup · Auto-dismiss 4 detik
        </p>
      </div>
    </div>
  );
}
