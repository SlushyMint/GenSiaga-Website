"use client";
// Force TS cache refresh

import { GameProvider, useGame } from "@/context/GameContext";
import LandingPage from "@/components/LandingPage";
import MissionHub from "@/components/MissionHub";
import PhishingGame from "@/components/PhishingGame";
import PasswordGame from "@/components/PasswordGame";
import TwoFAGame from "@/components/TwoFAGame";
import ResultsPage from "@/components/ResultsPage";
import SocEngGame from "@/components/SocEngGame";

function GameRouter() {
  const { view, currentGame } = useGame();

  if (view === "landing") return <LandingPage />;
  if (view === "hub") return <MissionHub />;
  if (view === "results") return <ResultsPage />;

  // Game view — route to correct game
  if (view === "game") {
    switch (currentGame) {
      case "phishing": return <PhishingGame />;
      case "password": return <PasswordGame />;
      case "2fa": return <TwoFAGame />;
      case "soceng": return <SocEngGame />;
      default: return <MissionHub />;
    }
  }

  return <LandingPage />;
}

export default function Home() {
  return (
    <GameProvider>
      <div className="relative">
        <GameRouter />
      </div>
    </GameProvider>
  );
}
