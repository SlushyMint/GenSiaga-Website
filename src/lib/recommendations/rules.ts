import type { CompetencySnapshotValues } from "@/lib/scoring/types";
import type { DifficultyTier } from "@/lib/scenarios/resolve";

export interface RecommendationResult {
  competencyGap: string;
  evidence: Record<string, unknown>;
  explanation: string;
  recommendedDifficulty: DifficultyTier;
  confidence: number;
  recommendedScenarioSlug: string | null;
}

// A scenario summary is all this engine needs to point a learner somewhere
// useful — the caller (attempts/actions.ts) resolves slug -> scenario id
// when persisting, keeping this module free of any DB dependency.
export interface ScenarioSummary {
  slug: string;
  title: string;
  targetCompetencies: string[];
}

// Thresholds are a first-pass product assumption (brief section 9's example
// rules), not a validated model. Kept as named constants so they're easy to
// tune without touching the rule logic itself.
const WEAK_THRESHOLD = 60;
const MASTERY_THRESHOLD = 80;

const DIMENSION_ORDER = [
  "threat_recognition",
  "decision_accuracy",
  "response_readiness",
  "privacy_awareness",
  "security_habits",
] as const;
type DimensionKey = (typeof DIMENSION_ORDER)[number];

const DIMENSION_LABELS: Record<DimensionKey, string> = {
  threat_recognition: "mengenali tanda-tanda ancaman",
  decision_accuracy: "mengambil keputusan yang aman",
  response_readiness: "kesiapan merespons dengan cepat",
  privacy_awareness: "kesadaran privasi data",
  security_habits: "kebiasaan keamanan digital (mis. password)",
};

function snapshotValue(snapshot: CompetencySnapshotValues, key: DimensionKey): number | null {
  switch (key) {
    case "threat_recognition":
      return snapshot.threatRecognition;
    case "decision_accuracy":
      return snapshot.decisionAccuracy;
    case "response_readiness":
      return snapshot.responseReadiness;
    case "privacy_awareness":
      return snapshot.privacyAwareness;
    case "security_habits":
      return snapshot.securityHabits;
  }
}

function scenarioFor(key: DimensionKey, scenarios: ScenarioSummary[]): ScenarioSummary | null {
  return scenarios.find((s) => s.targetCompetencies.includes(key)) ?? null;
}

/**
 * Deterministic, rule-based "what to work on next" — not machine learning.
 * Every branch returns the evidence it used, so the recommendation is
 * always explainable to both the learner and an educator.
 *
 * Priority order: (1) an already-measured dimension below the weak
 * threshold always wins — a real, demonstrated gap outranks exploring new
 * scenario types; (2) once no measured dimension is weak, nudge toward any
 * dimension that's never been assessed, so the 5-dimension profile actually
 * gets filled in before declaring mastery; (3) only once all 5 dimensions
 * have been measured AND are all strong does this declare "none" (mastery)
 * — a partial profile (e.g. only Phishing Net ever played) must never be
 * reported as full mastery, even if the 1-2 measured dimensions look great.
 */
export function computeRecommendation(
  snapshot: CompetencySnapshotValues | null,
  scenarios: ScenarioSummary[] = []
): RecommendationResult {
  if (!snapshot) {
    return {
      competencyGap: "baseline_assessment",
      evidence: { reason: "no_completed_attempts" },
      explanation: "Selesaikan quest pertamamu untuk mendapatkan rekomendasi belajar yang dipersonalisasi.",
      recommendedDifficulty: "beginner",
      confidence: 1,
      recommendedScenarioSlug: scenarios[0]?.slug ?? null,
    };
  }

  const tested = DIMENSION_ORDER.map((key) => ({ key, value: snapshotValue(snapshot, key) })).filter(
    (d): d is { key: DimensionKey; value: number } => d.value !== null
  );

  if (tested.length > 0) {
    const weakestTested = [...tested].sort((a, b) => a.value - b.value)[0];
    if (weakestTested.value < WEAK_THRESHOLD) {
      const scenario = scenarioFor(weakestTested.key, scenarios);
      return {
        competencyGap: weakestTested.key,
        evidence: { [weakestTested.key]: weakestTested.value, threshold: WEAK_THRESHOLD },
        explanation: scenario
          ? `Kemampuan ${DIMENSION_LABELS[weakestTested.key]} kamu masih di ${weakestTested.value}% (di bawah ${WEAK_THRESHOLD}%). Coba ulangi quest "${scenario.title}".`
          : `Kemampuan ${DIMENSION_LABELS[weakestTested.key]} kamu masih di ${weakestTested.value}% (di bawah ${WEAK_THRESHOLD}%).`,
        recommendedDifficulty: "beginner",
        confidence: 0.9,
        recommendedScenarioSlug: scenario?.slug ?? null,
      };
    }
  }

  const untested = DIMENSION_ORDER.find((key) => snapshotValue(snapshot, key) === null);
  if (untested) {
    const scenario = scenarioFor(untested, scenarios);
    return {
      competencyGap: untested,
      evidence: { reason: "not_yet_assessed" },
      explanation: scenario
        ? `Kamu belum pernah dinilai untuk ${DIMENSION_LABELS[untested]}. Coba quest "${scenario.title}" untuk melengkapi profil kompetensimu.`
        : `Kamu belum pernah dinilai untuk ${DIMENSION_LABELS[untested]}.`,
      recommendedDifficulty: "beginner",
      confidence: 0.8,
      recommendedScenarioSlug: scenario?.slug ?? null,
    };
  }

  // All 5 dimensions measured at this point.
  const weakestOverall = [...tested].sort((a, b) => a.value - b.value)[0]!;
  const allMastered = tested.every((d) => d.value >= MASTERY_THRESHOLD);

  if (allMastered) {
    return {
      competencyGap: "none",
      evidence: Object.fromEntries(tested.map((d) => [d.key, d.value])),
      explanation: `Kerja bagus! Cyber Resilience Score kamu ${snapshot.cyberResilienceScore ?? "-"}. Skenario baru dengan tingkat kesulitan lebih tinggi akan segera hadir.`,
      recommendedDifficulty: "intermediate",
      confidence: 0.7,
      recommendedScenarioSlug: null,
    };
  }

  const scenario = scenarioFor(weakestOverall.key, scenarios);
  return {
    competencyGap: "general_practice",
    evidence: { [weakestOverall.key]: weakestOverall.value },
    explanation: scenario
      ? `Terus berlatih untuk meningkatkan konsistensi, terutama pada ${DIMENSION_LABELS[weakestOverall.key]}.`
      : "Terus berlatih untuk meningkatkan konsistensi kemampuan keamanan digitalmu.",
    recommendedDifficulty: "beginner",
    confidence: 0.6,
    recommendedScenarioSlug: scenario?.slug ?? null,
  };
}
