"use client";

import { useEffect } from "react";
import { useGame } from "@/context/GameContext";
import MissionHub from "@/components/MissionHub";

export default function HubPage() {
  const { guestName, startAsGuest } = useGame();

  useEffect(() => {
    if (!guestName) startAsGuest();
  }, [guestName, startAsGuest]);

  return <MissionHub />;
}
