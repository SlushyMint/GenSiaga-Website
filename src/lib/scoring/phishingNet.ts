import type { PhishingAttemptSubmission, PhishingScenarioContent, ScoreBreakdown } from "./types";

/**
 * Deterministic, pure scoring for a Phishing Net attempt. No AI, no side
 * effects, no randomness — same input always produces the same output.
 */
export function scorePhishingNetAttempt(
  content: PhishingScenarioContent,
  submission: PhishingAttemptSubmission
): ScoreBreakdown {
  const validIds = new Set(content.warningSigns.map((sign) => sign.id));

  const correctIndicatorIds = submission.selectedIndicatorIds.filter((id) => validIds.has(id));
  const incorrectIndicatorIds = submission.selectedIndicatorIds.filter((id) => !validIds.has(id));
  const missedIndicatorIds = content.warningSigns
    .map((sign) => sign.id)
    .filter((id) => !correctIndicatorIds.includes(id));

  const rawPoints = content.warningSigns
    .filter((sign) => correctIndicatorIds.includes(sign.id))
    .reduce((sum, sign) => sum + sign.points, 0);
  const maxPoints = content.warningSigns.reduce((sum, sign) => sum + sign.points, 0);
  const percentage = maxPoints > 0 ? Math.round((rawPoints / maxPoints) * 100) : 0;

  // Falling for the trap forfeits the time bonus and all XP — this is the
  // one action the scenario treats as an outright failure, not a partial
  // score. Recognized indicators before the trap still count toward
  // threat-recognition history; they just earn nothing this attempt.
  const remainingSeconds = Math.max(0, content.timeLimitSeconds - submission.responseTimeMs / 1000);
  const timeBonusPoints = submission.trapTriggered ? 0 : Math.floor(remainingSeconds * 2);
  const totalPoints = rawPoints + timeBonusPoints;
  const xp = submission.trapTriggered ? 0 : Math.floor(rawPoints * 1.5) + timeBonusPoints;

  const threatRecognition =
    content.warningSigns.length > 0
      ? Math.round((correctIndicatorIds.length / content.warningSigns.length) * 100)
      : 0;
  // Decision accuracy here is a single binary decision point (click the
  // fake CTA or don't) — deliberately independent of how many warning
  // signs were spotted, since "safest response" and "threat recognition"
  // are different competencies even when correlated in this scenario.
  const decisionAccuracy = submission.trapTriggered ? 0 : 100;

  const reasons: string[] = content.warningSigns.map((sign) =>
    correctIndicatorIds.includes(sign.id)
      ? `Ditemukan: ${sign.label} (+${sign.points} poin)`
      : `Terlewat: ${sign.label}`
  );
  reasons.push(
    submission.trapTriggered
      ? `Terjebak: ${content.trapAction.description}`
      : "Tidak terjebak oleh tautan/CTA phishing."
  );

  return {
    rawPoints,
    timeBonusPoints,
    totalPoints,
    xp,
    maxPoints,
    percentage,
    correctIndicatorIds,
    missedIndicatorIds,
    incorrectIndicatorIds,
    trapTriggered: submission.trapTriggered,
    reasons,
    competencyDeltas: {
      threatRecognition,
      decisionAccuracy,
      responseReadiness: null,
      privacyAwareness: null,
      securityHabits: null,
    },
  };
}
