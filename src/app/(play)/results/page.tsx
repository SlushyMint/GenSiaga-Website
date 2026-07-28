"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import ResultsPage from "@/components/ResultsPage";

export default function ResultsRoute() {
  const { gameCompleted } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (!gameCompleted) router.replace("/hub");
  }, [gameCompleted, router]);

  if (!gameCompleted) return null;

  return <ResultsPage />;
}
