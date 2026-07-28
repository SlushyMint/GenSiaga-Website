"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useGame, type GameId } from "@/context/GameContext";
import PhishingGame from "@/components/PhishingGame";
import PasswordGame from "@/components/PasswordGame";
import TwoFAGame from "@/components/TwoFAGame";
import SocEngGame from "@/components/SocEngGame";

const VALID_GAMES: GameId[] = ["phishing", "password", "2fa", "soceng"];

export default function PlayGamePage() {
  const params = useParams<{ game: string }>();
  const router = useRouter();
  const { currentGame, selectGame } = useGame();
  const gameId = params.game as GameId;
  const isValid = VALID_GAMES.includes(gameId);

  useEffect(() => {
    if (!isValid) {
      router.replace("/hub");
      return;
    }
    if (currentGame !== gameId) selectGame(gameId);
  }, [isValid, gameId, currentGame, selectGame, router]);

  if (!isValid) return null;

  switch (gameId) {
    case "phishing":
      return <PhishingGame />;
    case "password":
      return <PasswordGame />;
    case "2fa":
      return <TwoFAGame />;
    case "soceng":
      return <SocEngGame />;
    default:
      return null;
  }
}
