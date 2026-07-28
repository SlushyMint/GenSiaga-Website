"use client";

import { GameProvider } from "@/context/GameContext";

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <GameProvider>
      <div className="relative">{children}</div>
    </GameProvider>
  );
}
