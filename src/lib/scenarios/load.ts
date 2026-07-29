"use client";

import { createClient } from "@/lib/supabase/client";
import { pickVariant, type DifficultyTier, type ScenarioVariantRow } from "./resolve";

export interface LoadedScenario<TContent> {
  id: string;
  version: number;
  difficulty: DifficultyTier;
  content: TContent;
}

/**
 * Fetches every published scenario row for a game and picks one variant at
 * the given difficulty tier (see pickVariant). Returns null on a missing
 * game, an empty result, or a query error — callers treat this the same as
 * today's "scenario not available" case.
 */
export async function loadScenarioForGame<TContent>(
  gameKey: string,
  difficulty: DifficultyTier
): Promise<LoadedScenario<TContent> | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("scenarios")
    .select("id, slug, version, difficulty, content")
    .eq("game_key", gameKey)
    .eq("status", "published");

  if (error || !data || data.length === 0) return null;

  const picked = pickVariant(data as ScenarioVariantRow<TContent>[], difficulty);
  if (!picked) return null;

  return { id: picked.id, version: picked.version, difficulty: picked.difficulty, content: picked.content };
}
