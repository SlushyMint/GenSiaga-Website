"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

export type View = "landing" | "hub" | "game" | "results";
export type GameId = "phishing" | "password" | "2fa" | "soceng";

const GAME_TIMERS: Record<GameId, number> = {
  phishing: 60,
  password: 90,
  "2fa": 45,
  soceng: 90,
};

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
}

interface GameContextType extends GameState {
  startAsGuest: (name?: string) => void;
  selectGame: (gameId: GameId) => void;
  flagFound: (flagId: string, points: number) => void;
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

  const selectGame = useCallback((gameId: GameId) => {
    setState((prev) => ({
      ...prev,
      currentGame: gameId,
      score: 0,
      xp: 0,
      foundFlags: [],
      timeLeft: GAME_TIMERS[gameId],
      gameCompleted: false,
      view: "game",
    }));
    router.push(`/play/${gameId}`);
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
    <GameContext.Provider value={{ ...state, startAsGuest, selectGame, flagFound, completeGame, goToHub, setTimeLeft }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}
