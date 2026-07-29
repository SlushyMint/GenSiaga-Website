import type { PhishingAttemptSubmission, PhishingScenarioContent, ScoreBreakdown } from "./types";

// Cost of a hint when the scenario doesn't specify its own hintPenalty.
export const DEFAULT_HINT_PENALTY = 25;

/**
 * Deterministic, pure scoring for a Phishing Net attempt. No AI, no side
 * effects, no randomness — same input always produces the same output.
 */
export function scorePhishingNetAttempt(
  content: PhishingScenarioContent,
  submission: PhishingAttemptSubmission
): ScoreBreakdown {
  const validIds = new Set(content.warningSigns.map((sign) => sign.id));
  const decoys = content.decoys ?? [];
  const decoysById = new Map(decoys.map((d) => [d.id, d]));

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

  // Guessing must cost something: each decoy clicked deducts that decoy's
  // penalty, each hint deducts the scenario's hint cost. Ids that match
  // neither a sign nor a decoy (only reachable by a tampered client — the
  // UI can't produce them) deduct nothing but still land in
  // incorrectIndicatorIds and hurt precision below.
  const decoyPenalty = incorrectIndicatorIds.reduce((sum, id) => sum + (decoysById.get(id)?.penalty ?? 0), 0);
  const hintPenalty = submission.hintsUsed * (content.hintPenalty ?? DEFAULT_HINT_PENALTY);
  const penaltyPoints = decoyPenalty + hintPenalty;

  // Falling for the trap forfeits the time bonus and all XP — this is the
  // one action the scenario treats as an outright failure, not a partial
  // score. Recognized indicators before the trap still count toward
  // threat-recognition history; they just earn nothing this attempt.
  const remainingSeconds = Math.max(0, content.timeLimitSeconds - submission.responseTimeMs / 1000);
  const timeBonusPoints = submission.trapTriggered ? 0 : Math.floor(remainingSeconds * 2);
  const earnedPoints = Math.max(0, rawPoints - penaltyPoints);
  const totalPoints = earnedPoints + timeBonusPoints;
  const xp = submission.trapTriggered ? 0 : Math.floor(earnedPoints * 1.5) + timeBonusPoints;

  // Signs are tagged by which competency recognizing them demonstrates
  // (default threat_recognition, see types.ts). Untagged v1 content is all
  // threat signs, so this reduces to the original single-dimension formula
  // for every scenario that predates tagging.
  const threatSigns = content.warningSigns.filter((s) => (s.competency ?? "threat_recognition") === "threat_recognition");
  const privacySigns = content.warningSigns.filter((s) => s.competency === "privacy_awareness");

  // Precision-aware: wrong clicks subtract from the found count, floored at
  // 0, so with decoys present "click everything" scores near zero instead
  // of 100%. Recall-only (the old formula) falls out naturally when there
  // are no wrong clicks. Wrong clicks are charged against threat
  // recognition specifically — flagging something innocent is a judgment
  // failure, not a privacy one.
  const foundThreat = threatSigns.filter((s) => correctIndicatorIds.includes(s.id)).length;
  const threatRecognition =
    threatSigns.length > 0
      ? Math.round((Math.max(0, foundThreat - incorrectIndicatorIds.length) / threatSigns.length) * 100)
      : null;
  const foundPrivacy = privacySigns.filter((s) => correctIndicatorIds.includes(s.id)).length;
  const privacyAwareness = privacySigns.length > 0 ? Math.round((foundPrivacy / privacySigns.length) * 100) : null;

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
  for (const id of incorrectIndicatorIds) {
    const decoy = decoysById.get(id);
    if (decoy) reasons.push(`Salah tandai: ${decoy.label} (-${decoy.penalty} poin)`);
  }
  if (submission.hintsUsed > 0) {
    reasons.push(`Menggunakan ${submission.hintsUsed} petunjuk (-${hintPenalty} poin)`);
  }
  reasons.push(
    submission.trapTriggered
      ? `Terjebak: ${content.trapAction.description}`
      : "Tidak terjebak oleh tautan/CTA phishing."
  );

  return {
    rawPoints,
    penaltyPoints,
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
      privacyAwareness,
      securityHabits: null,
    },
  };
}
