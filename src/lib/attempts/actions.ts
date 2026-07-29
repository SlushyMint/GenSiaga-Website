"use server";

import { createClient } from "@/lib/supabase/server";
import { scorePhishingNetAttempt } from "@/lib/scoring/phishingNet";
import { scorePasswordMixAttempt } from "@/lib/scoring/passwordMix";
import { scoreTwoFAAttempt } from "@/lib/scoring/twoFA";
import { scoreSocEngAttempt } from "@/lib/scoring/socEng";
import { CRS_WEIGHTS_VERSION, mergeCompetencySnapshot } from "@/lib/scoring/competency";
import type {
  CompetencyDeltas,
  CompetencySnapshotValues,
  PasswordMixScenarioContent,
  PasswordMixScoreBreakdown,
  PhishingScenarioContent,
  ScoreBreakdown,
  SocEngScenarioContent,
  SocEngScoreBreakdown,
  TwoFAScenarioContent,
  TwoFAScoreBreakdown,
} from "@/lib/scoring/types";
import { computeRecommendation, type ScenarioSummary } from "@/lib/recommendations/rules";
import { enrichExplanation } from "@/lib/recommendations/aiExplain";
import { env } from "@/lib/env";
import {
  submitPhishingNetAttemptSchema,
  submitPasswordMixAttemptSchema,
  submitTwoFAAttemptSchema,
  submitSocEngAttemptSchema,
  type SubmitPhishingNetAttemptInput,
  type SubmitPasswordMixAttemptInput,
  type SubmitTwoFAAttemptInput,
  type SubmitSocEngAttemptInput,
} from "./schema";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface SubmitAttemptResult<TScore> {
  score: TScore;
  saved: boolean;
  competency: CompetencySnapshotValues | null;
}

/**
 * Fetches the scenario the client claims it played, by id — not by a fixed
 * slug — since a game can now have several interchangeable variants/tiers
 * (see src/lib/scenarios/resolve.ts). Content still never comes from the
 * client: this re-fetches from the DB and asserts both `status='published'`
 * and that the row actually belongs to the expected game, so a tampered
 * client can at most name a different published variant of the SAME game —
 * never inject content, reach a draft, or cross into another game.
 */
async function fetchPublishedScenarioById(supabase: SupabaseServerClient, id: string, expectedGameKey: string) {
  const { data, error } = await supabase
    .from("scenarios")
    .select("id, version, content, game_key")
    .eq("id", id)
    .eq("status", "published")
    .single();

  if (error || !data || data.game_key !== expectedGameKey) {
    throw new Error("Scenario is not available.");
  }
  return data;
}

async function findExistingAttempt(supabase: SupabaseServerClient, clientToken: string) {
  const { data } = await supabase
    .from("attempts")
    .select("score_breakdown")
    .eq("client_token", clientToken)
    .maybeSingle();
  return data;
}

async function nextAttemptNumber(supabase: SupabaseServerClient, userId: string, scenarioId: string) {
  const { count } = await supabase
    .from("attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("scenario_id", scenarioId);
  return (count ?? 0) + 1;
}

/**
 * Shared tail of every submit*Attempt action once an attempt row has been
 * inserted: merge the competency snapshot, recompute the "what's next"
 * recommendation across ALL published scenarios (not just this one), and
 * persist both. Factored out because this logic is identical regardless of
 * which scenario type produced the attempt.
 */
async function persistCompetencyAndRecommendation(
  supabase: SupabaseServerClient,
  userId: string,
  attemptId: string,
  deltas: CompetencyDeltas
): Promise<CompetencySnapshotValues> {
  const { data: previousSnapshot } = await supabase
    .from("competency_snapshots")
    .select(
      "threat_recognition, decision_accuracy, response_readiness, privacy_awareness, security_habits, cyber_resilience_score"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const previousValues: CompetencySnapshotValues | null = previousSnapshot
    ? {
        threatRecognition: previousSnapshot.threat_recognition,
        decisionAccuracy: previousSnapshot.decision_accuracy,
        responseReadiness: previousSnapshot.response_readiness,
        privacyAwareness: previousSnapshot.privacy_awareness,
        securityHabits: previousSnapshot.security_habits,
        cyberResilienceScore: previousSnapshot.cyber_resilience_score,
      }
    : null;

  const nextValues = mergeCompetencySnapshot(previousValues, deltas);

  await supabase.from("competency_snapshots").insert({
    user_id: userId,
    attempt_id: attemptId,
    threat_recognition: nextValues.threatRecognition,
    decision_accuracy: nextValues.decisionAccuracy,
    response_readiness: nextValues.responseReadiness,
    privacy_awareness: nextValues.privacyAwareness,
    security_habits: nextValues.securityHabits,
    cyber_resilience_score: nextValues.cyberResilienceScore,
    weights_version: CRS_WEIGHTS_VERSION,
  });

  const { data: publishedScenarios } = await supabase
    .from("scenarios")
    .select("slug, title, target_competencies")
    .eq("status", "published");

  const scenarioSummaries: ScenarioSummary[] = (publishedScenarios ?? []).map((s) => ({
    slug: s.slug,
    title: s.title,
    targetCompetencies: s.target_competencies,
  }));

  const recommendation = computeRecommendation(nextValues, scenarioSummaries);

  let explanation = recommendation.explanation;
  let explanationSource: "rules" | "ai" = "rules";
  if (env.AI_FEEDBACK_ENABLED === "true") {
    const enriched = await enrichExplanation(recommendation).catch(() => null);
    if (enriched) {
      explanation = enriched;
      explanationSource = "ai";
    }
  }

  let recommendedScenarioId: string | null = null;
  if (recommendation.recommendedScenarioSlug) {
    const { data: recScenario } = await supabase
      .from("scenarios")
      .select("id")
      .eq("slug", recommendation.recommendedScenarioSlug)
      .eq("status", "published")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    recommendedScenarioId = recScenario?.id ?? null;
  }

  await supabase.from("recommendations").insert({
    user_id: userId,
    competency_gap: recommendation.competencyGap,
    evidence: recommendation.evidence,
    recommended_scenario_id: recommendedScenarioId,
    recommended_difficulty: recommendation.recommendedDifficulty,
    explanation,
    explanation_source: explanationSource,
    confidence: recommendation.confidence,
  });

  return nextValues;
}

/**
 * Scores a Phishing Net attempt authoritatively server-side (the client's
 * copy of the scenario content is never trusted for scoring), and persists
 * it — attempt + updated competency snapshot — only when the caller is
 * logged in. Guests still get a real, server-computed score back; it just
 * isn't saved, mirroring the leaderboard's guest behavior.
 */
export async function submitPhishingNetAttempt(
  input: SubmitPhishingNetAttemptInput
): Promise<SubmitAttemptResult<ScoreBreakdown>> {
  const parsed = submitPhishingNetAttemptSchema.parse(input);
  const supabase = await createClient();

  const scenario = await fetchPublishedScenarioById(supabase, parsed.scenarioId, "phishing-net");
  const content = scenario.content as PhishingScenarioContent;
  const score = scorePhishingNetAttempt(content, parsed);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { score, saved: false, competency: null };

  const existingAttempt = await findExistingAttempt(supabase, parsed.clientToken);
  if (existingAttempt) {
    return { score: existingAttempt.score_breakdown as ScoreBreakdown, saved: true, competency: null };
  }

  const { data: insertedAttempt, error: insertError } = await supabase
    .from("attempts")
    .insert({
      user_id: user.id,
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      attempt_number: await nextAttemptNumber(supabase, user.id, scenario.id),
      client_token: parsed.clientToken,
      selected_indicators: parsed.selectedIndicatorIds,
      missed_indicators: score.missedIndicatorIds,
      incorrect_indicators: score.incorrectIndicatorIds,
      selected_action: parsed.trapTriggered ? "clicked_fake_cta" : "avoided_trap",
      response_time_ms: parsed.responseTimeMs,
      hints_used: parsed.hintsUsed,
      confidence_level: parsed.confidenceLevel ?? null,
      score_breakdown: score,
    })
    .select("id")
    .single();

  if (insertError || !insertedAttempt) throw new Error("Failed to record attempt.");

  const competency = await persistCompetencyAndRecommendation(
    supabase,
    user.id,
    insertedAttempt.id,
    score.competencyDeltas
  );

  return { score, saved: true, competency };
}

/**
 * Scores a Password Mix attempt authoritatively server-side from the
 * submitted round passwords (see scorePasswordMixAttempt) — same
 * authoritative/idempotent/guest-friendly shape as submitPhishingNetAttempt.
 */
export async function submitPasswordMixAttempt(
  input: SubmitPasswordMixAttemptInput
): Promise<SubmitAttemptResult<PasswordMixScoreBreakdown>> {
  const parsed = submitPasswordMixAttemptSchema.parse(input);
  const supabase = await createClient();

  const scenario = await fetchPublishedScenarioById(supabase, parsed.scenarioId, "password-mix");
  const content = scenario.content as PasswordMixScenarioContent;
  const score = scorePasswordMixAttempt(content, parsed);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { score, saved: false, competency: null };

  const existingAttempt = await findExistingAttempt(supabase, parsed.clientToken);
  if (existingAttempt) {
    return { score: existingAttempt.score_breakdown as PasswordMixScoreBreakdown, saved: true, competency: null };
  }

  const { data: insertedAttempt, error: insertError } = await supabase
    .from("attempts")
    .insert({
      user_id: user.id,
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      attempt_number: await nextAttemptNumber(supabase, user.id, scenario.id),
      client_token: parsed.clientToken,
      selected_indicators: [],
      missed_indicators: [],
      incorrect_indicators: [],
      selected_action: score.roundScores.every((s) => s > 0) ? "all_rounds_passed" : "some_rounds_failed",
      response_time_ms: parsed.responseTimeMs,
      hints_used: 0,
      score_breakdown: score,
    })
    .select("id")
    .single();

  if (insertError || !insertedAttempt) throw new Error("Failed to record attempt.");

  const competency = await persistCompetencyAndRecommendation(
    supabase,
    user.id,
    insertedAttempt.id,
    score.competencyDeltas
  );

  return { score, saved: true, competency };
}

/**
 * Scores a 2FA Quest attempt server-side. Per-round `matched` is a
 * client-reported signal (the OTP is ephemeral client-side randomness, not
 * pre-authored content — see types.ts) but everything derivable from
 * scenario content (points, time bonus, XP ceiling) is still recomputed
 * authoritatively.
 */
export async function submitTwoFAAttempt(
  input: SubmitTwoFAAttemptInput
): Promise<SubmitAttemptResult<TwoFAScoreBreakdown>> {
  const parsed = submitTwoFAAttemptSchema.parse(input);
  const supabase = await createClient();

  const scenario = await fetchPublishedScenarioById(supabase, parsed.scenarioId, "2fa-quest");
  const content = scenario.content as TwoFAScenarioContent;
  const score = scoreTwoFAAttempt(content, parsed);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { score, saved: false, competency: null };

  const existingAttempt = await findExistingAttempt(supabase, parsed.clientToken);
  if (existingAttempt) {
    return { score: existingAttempt.score_breakdown as TwoFAScoreBreakdown, saved: true, competency: null };
  }

  const { data: insertedAttempt, error: insertError } = await supabase
    .from("attempts")
    .insert({
      user_id: user.id,
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      attempt_number: await nextAttemptNumber(supabase, user.id, scenario.id),
      client_token: parsed.clientToken,
      selected_indicators: [],
      missed_indicators: [],
      incorrect_indicators: [],
      selected_action: `matched_${score.matchedCount}_of_${content.challenges.length}`,
      response_time_ms: null,
      hints_used: 0,
      score_breakdown: score,
    })
    .select("id")
    .single();

  if (insertError || !insertedAttempt) throw new Error("Failed to record attempt.");

  const competency = await persistCompetencyAndRecommendation(
    supabase,
    user.id,
    insertedAttempt.id,
    score.competencyDeltas
  );

  return { score, saved: true, competency };
}

/**
 * Scores a SocEng Chat attempt server-side by replaying the submitted
 * choice sequence against the dialogue tree in scenario content — fully
 * authoritative, the client's claimed win/lose outcome is never trusted.
 */
export async function submitSocEngAttempt(
  input: SubmitSocEngAttemptInput
): Promise<SubmitAttemptResult<SocEngScoreBreakdown>> {
  const parsed = submitSocEngAttemptSchema.parse(input);
  const supabase = await createClient();

  const scenario = await fetchPublishedScenarioById(supabase, parsed.scenarioId, "soceng-chat");
  const content = scenario.content as SocEngScenarioContent;
  const score = scoreSocEngAttempt(content, parsed);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { score, saved: false, competency: null };

  const existingAttempt = await findExistingAttempt(supabase, parsed.clientToken);
  if (existingAttempt) {
    return { score: existingAttempt.score_breakdown as SocEngScoreBreakdown, saved: true, competency: null };
  }

  const { data: insertedAttempt, error: insertError } = await supabase
    .from("attempts")
    .insert({
      user_id: user.id,
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      attempt_number: await nextAttemptNumber(supabase, user.id, scenario.id),
      client_token: parsed.clientToken,
      selected_indicators: [],
      missed_indicators: [],
      incorrect_indicators: [],
      selected_action: score.outcome === "win" ? "blocked_scammer" : "fell_for_apk",
      response_time_ms: null,
      hints_used: 0,
      score_breakdown: score,
    })
    .select("id")
    .single();

  if (insertError || !insertedAttempt) throw new Error("Failed to record attempt.");

  const competency = await persistCompetencyAndRecommendation(
    supabase,
    user.id,
    insertedAttempt.id,
    score.competencyDeltas
  );

  return { score, saved: true, competency };
}
