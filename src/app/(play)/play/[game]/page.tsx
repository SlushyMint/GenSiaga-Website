"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useGame, type GameId } from "@/context/GameContext";
import { isDifficultyTier, type DifficultyTier } from "@/lib/scenarios/resolve";
import PhishingGame from "@/components/PhishingGame";
import PasswordGame from "@/components/PasswordGame";
import TwoFAGame from "@/components/TwoFAGame";
import SocEngGame from "@/components/SocEngGame";

const VALID_GAMES: GameId[] = ["phishing", "password", "2fa", "soceng"];

function PlayGameContent() {
  const params = useParams<{ game: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currentGame, selectGame } = useGame();
  const gameId = params.game as GameId;
  const isValid = VALID_GAMES.includes(gameId);

  const levelParam = searchParams.get("level");
  const difficulty: DifficultyTier = isDifficultyTier(levelParam) ? levelParam : "beginner";

  useEffect(() => {
    if (!isValid) {
      router.replace("/hub");
      return;
    }
    // Preserves the URL's ?level= (e.g. on a direct link or page refresh)
    // instead of defaulting to beginner whenever context state doesn't
    // already match this route.
    if (currentGame !== gameId) selectGame(gameId, difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isValid, gameId, currentGame, selectGame, router]);

  if (!isValid) return null;

  switch (gameId) {
    case "phishing":
      return <PhishingGame difficulty={difficulty} />;
    case "password":
      return <PasswordGame difficulty={difficulty} />;
    case "2fa":
      return <TwoFAGame difficulty={difficulty} />;
    case "soceng":
      return <SocEngGame difficulty={difficulty} />;
    default:
      return null;
  }
}

export default function PlayGamePage() {
  return (
    <Suspense fallback={null}>
      <PlayGameContent />
    </Suspense>
  );
}
