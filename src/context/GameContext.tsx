"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { DifficultyTier } from "@/lib/scenarios/resolve";

export type View = "landing" | "hub" | "game" | "results";
export type GameId = "phishing" | "password" | "2fa" | "soceng";

const GAME_TIMERS: Record<GameId, number> = {
  phishing: 60,
  password: 90,
  "2fa": 45,
  soceng: 90,
};

/** What the results screen needs to request a post-game debrief. Kept
 *  minimal on purpose — the explanation text itself is re-read server-side
 *  from the scenario row, never carried through the client. */
export interface LastAttemptSummary {
  scenarioId: string;
  missedIndicatorIds: string[];
}

export interface GameState {
  view: View;
  guestName: string;
  currentGame: GameId | null;
  score: number;
  xp: number;
  foundFlags: string[];
  totalFlags: number;
  timeLeft: number;
  gameCompleted: boolean;
  completedQuests: GameId[];
  lastResultWin: boolean;
  lastAttempt: LastAttemptSummary | null;
}

interface GameContextType extends GameState {
  startAsGuest: (name?: string) => void;
  selectGame: (gameId: GameId, difficulty?: DifficultyTier) => void;
  flagFound: (flagId: string, points: number) => void;
  deductPoints: (points: number) => void;
  setLastAttempt: (summary: LastAttemptSummary) => void;
  completeGame: (finalScore: number, finalXP: number, isWin?: boolean) => void;
  goToHub: () => void;
  setTimeLeft: (t: number | ((prev: number) => number)) => void;
}

const GameContext = createContext<GameContextType | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<GameState>({
    view: "landing",
    guestName: "",
    currentGame: null,
    score: 0,
    xp: 0,
    foundFlags: [],
    totalFlags: 5,
    timeLeft: 60,
    gameCompleted: false,
    completedQuests: [],
    lastResultWin: true,
    lastAttempt: null,
  });

  const startAsGuest = useCallback((name?: string) => {
    const guestId = Math.floor(Math.random() * 9000) + 1000;
    const guestName = name && name.trim() !== "" ? name.trim() : `Agent_${guestId}`;
    setState((prev) => ({
      ...prev,
      guestName: guestName,
      view: "hub",
    }));
    router.push("/hub");
  }, [router]);

  const selectGame = useCallback((gameId: GameId, difficulty: DifficultyTier = "beginner") => {
    setState((prev) => ({
      ...prev,
      currentGame: gameId,
      score: 0,
      xp: 0,
      foundFlags: [],
      timeLeft: GAME_TIMERS[gameId],
      gameCompleted: false,
      lastAttempt: null,
      view: "game",
    }));
    router.push(`/play/${gameId}?level=${difficulty}`);
  }, [router]);

  const flagFound = useCallback((flagId: string, points: number) => {
    setState((prev) => {
      if (prev.foundFlags.includes(flagId)) return prev;
      return {
        ...prev,
        foundFlags: [...prev.foundFlags, flagId],
        score: prev.score + points,
        xp: prev.xp + Math.floor(points * 1.5),
      };
    });
  }, []);

  // Penalty for a wrong click / hint — the HUD score mirrors the server's
  // floor-at-zero rule so the display never goes negative.
  const deductPoints = useCallback((points: number) => {
    setState((prev) => ({
      ...prev,
      score: Math.max(0, prev.score - points),
      xp: Math.max(0, prev.xp - Math.floor(points * 1.5)),
    }));
  }, []);

  const setLastAttempt = useCallback((summary: LastAttemptSummary) => {
    setState((prev) => ({ ...prev, lastAttempt: summary }));
  }, []);

  const completeGame = useCallback((finalScore: number, finalXP: number, isWin: boolean = true) => {
    setState((prev) => {
      const newCompleted = isWin && prev.currentGame && !prev.completedQuests.includes(prev.currentGame)
        ? [...prev.completedQuests, prev.currentGame]
        : prev.completedQuests;

      return {
        ...prev,
        score: finalScore,
        xp: finalXP,
        gameCompleted: true,
        completedQuests: newCompleted,
        lastResultWin: isWin,
        view: "results",
      };
    });
    router.push("/results");
  }, [router]);

  const goToHub = useCallback(() => {
    setState((prev) => ({
      ...prev,
      view: "hub",
      currentGame: null,
      score: 0,
      xp: 0,
      foundFlags: [],
      timeLeft: 60,
      gameCompleted: false,
    }));
    router.push("/hub");
  }, [router]);

  const setTimeLeft = useCallback((t: number | ((prev: number) => number)) => {
    setState((prev) => ({
      ...prev,
      timeLeft: typeof t === "function" ? t(prev.timeLeft) : t,
    }));
  }, []);

  return (
    <GameContext.Provider value={{ ...state, startAsGuest, selectGame, flagFound, deductPoints, setLastAttempt, completeGame, goToHub, setTimeLeft }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}
