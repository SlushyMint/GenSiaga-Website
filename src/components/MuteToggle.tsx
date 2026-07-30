"use client";

import { Volume2, VolumeX } from "lucide-react";

interface Props {
  muted: boolean;
  onToggle: () => void;
  /** HUD chrome differs per game; caller passes its own class. */
  className?: string;
}

export default function MuteToggle({ muted, onToggle, className }: Props) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={className}
      aria-pressed={muted}
      title={muted ? "Nyalakan suara" : "Matikan suara"}
      aria-label={muted ? "Nyalakan suara" : "Matikan suara"}
    >
      {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
    </button>
  );
}
