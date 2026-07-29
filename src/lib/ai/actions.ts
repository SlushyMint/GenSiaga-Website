"use server";

import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import type { PhishingScenarioContent } from "@/lib/scoring/types";
import { rewriteDebrief, type DebriefItem } from "./debrief";

export interface DebriefView {
  /** The deterministic teaching content — always present, always from the DB. */
  items: DebriefItem[];
  /** LLM-reworded paragraph, or null when disabled/unavailable. */
  prose: string | null;
  source: "rules" | "ai";
}

const MAX_ITEMS = 8;

/**
 * Builds the post-game debrief for the flags a learner missed.
 *
 * The substance is entirely deterministic: explanation text is re-read from
 * the scenario row server-side, never taken from the client (the client only
 * says *which* ids it missed, and anything that doesn't match a real sign in
 * that scenario is simply dropped). The LLM step is optional wording only —
 * if it's disabled, slow, or fails, `prose` is null and the caller shows
 * `items` as a plain list.
 */
export async function getPhishingDebrief(scenarioId: string, missedIndicatorIds: string[]): Promise<DebriefView> {
  const empty: DebriefView = { items: [], prose: null, source: "rules" };
  if (missedIndicatorIds.length === 0) return empty;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scenarios")
    .select("content, game_key")
    .eq("id", scenarioId)
    .eq("status", "published")
    .single();

  if (error || !data || data.game_key !== "phishing-net") return empty;

  const content = data.content as PhishingScenarioContent;
  const missed = new Set(missedIndicatorIds);
  const items: DebriefItem[] = content.warningSigns
    .filter((sign) => missed.has(sign.id))
    .slice(0, MAX_ITEMS)
    .map((sign) => ({ label: sign.label, explanation: sign.explanation }));

  if (items.length === 0) return empty;

  if (env.AI_FEEDBACK_ENABLED === "true") {
    const prose = await rewriteDebrief(items).catch(() => null);
    if (prose) return { items, prose, source: "ai" };
  }

  return { items, prose: null, source: "rules" };
}
