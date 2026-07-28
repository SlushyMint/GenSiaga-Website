"use server";

import { createClient } from "@/lib/supabase/server";

export interface RecommendationView {
  competencyGap: string;
  explanation: string;
  recommendedDifficulty: string | null;
  explanationSource: "rules" | "ai";
}

/**
 * Read-only: returns the learner's most recently computed recommendation.
 * Recommendations are (re)computed as a side effect of submitting an
 * attempt (see lib/attempts/actions.ts) — this never writes.
 */
export async function getLatestRecommendation(): Promise<RecommendationView | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("recommendations")
    .select("competency_gap, explanation, recommended_difficulty, explanation_source")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;

  return {
    competencyGap: data.competency_gap,
    explanation: data.explanation,
    recommendedDifficulty: data.recommended_difficulty,
    explanationSource: data.explanation_source === "ai" ? "ai" : "rules",
  };
}
