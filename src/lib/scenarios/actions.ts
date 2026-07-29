"use server";

import { createClient } from "@/lib/supabase/server";
import type { DifficultyTier } from "./resolve";

/**
 * Which difficulty tiers actually have published content per game, so the
 * Hub's tier selector never offers a tier that would just silently fall
 * back to a different one (see pickVariant). Public read (guests can play
 * too), same as the scenarios table's own RLS policy.
 */
export async function listAvailableDifficulties(): Promise<Record<string, DifficultyTier[]>> {
  const supabase = await createClient();
  const { data } = await supabase.from("scenarios").select("game_key, difficulty").eq("status", "published");

  const byGame = new Map<string, Set<DifficultyTier>>();
  for (const row of data ?? []) {
    const set = byGame.get(row.game_key) ?? new Set<DifficultyTier>();
    set.add(row.difficulty as DifficultyTier);
    byGame.set(row.game_key, set);
  }

  return Object.fromEntries([...byGame.entries()].map(([gameKey, tiers]) => [gameKey, [...tiers]]));
}
