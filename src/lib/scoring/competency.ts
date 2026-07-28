import type { CompetencyDeltas, CompetencySnapshotValues } from "./types";

/**
 * Cyber Resilience Score weights, per the brief's initial proposal. These
 * are a PRODUCT ASSUMPTION pending expert validation, not a tuned model —
 * kept as a named, versioned constant so they can change without touching
 * the merge logic, and so the version travels with every stored snapshot.
 */
export const CRS_WEIGHTS = {
  threatRecognition: 0.3,
  decisionAccuracy: 0.25,
  responseReadiness: 0.2,
  privacyAwareness: 0.15,
  securityHabits: 0.1,
} as const;

export const CRS_WEIGHTS_VERSION = "v1";

function blend(previous: number | null, next: number | null): number | null {
  if (next === null) return previous;
  if (previous === null) return next;
  // Simple rolling average: repeated practice smooths out a single lucky
  // or unlucky attempt without needing a full weighted-history model yet.
  return Math.round((previous + next) / 2);
}

/**
 * Merge one attempt's competency deltas into the learner's running
 * competency snapshot. Dimensions the attempt didn't test are carried
 * forward unchanged (never zeroed out just because this scenario didn't
 * measure them). The Cyber Resilience Score is only computed once every
 * dimension has at least one real measurement — a partial profile never
 * produces a misleading composite score.
 */
export function mergeCompetencySnapshot(
  previous: CompetencySnapshotValues | null,
  deltas: CompetencyDeltas
): CompetencySnapshotValues {
  const threatRecognition = blend(previous?.threatRecognition ?? null, deltas.threatRecognition);
  const decisionAccuracy = blend(previous?.decisionAccuracy ?? null, deltas.decisionAccuracy);
  const responseReadiness = blend(previous?.responseReadiness ?? null, deltas.responseReadiness);
  const privacyAwareness = blend(previous?.privacyAwareness ?? null, deltas.privacyAwareness);
  const securityHabits = blend(previous?.securityHabits ?? null, deltas.securityHabits);

  const allAssessed =
    threatRecognition !== null &&
    decisionAccuracy !== null &&
    responseReadiness !== null &&
    privacyAwareness !== null &&
    securityHabits !== null;

  const cyberResilienceScore = allAssessed
    ? Math.round(
        threatRecognition * CRS_WEIGHTS.threatRecognition +
          decisionAccuracy * CRS_WEIGHTS.decisionAccuracy +
          responseReadiness * CRS_WEIGHTS.responseReadiness +
          privacyAwareness * CRS_WEIGHTS.privacyAwareness +
          securityHabits * CRS_WEIGHTS.securityHabits
      )
    : null;

  return {
    threatRecognition,
    decisionAccuracy,
    responseReadiness,
    privacyAwareness,
    securityHabits,
    cyberResilienceScore,
  };
}
