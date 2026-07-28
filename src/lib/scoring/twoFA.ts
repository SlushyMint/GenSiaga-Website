import type { TwoFAAttemptSubmission, TwoFAScenarioContent, TwoFAScoreBreakdown } from "./types";

/**
 * Deterministic scoring for a 2FA Quest attempt. The OTP itself is
 * ephemeral client-side randomness (see types.ts comment on
 * TwoFAAttemptSubmission), so `matched` is a client-reported signal;
 * everything derivable from scenario content (points, time bonus, XP) is
 * still recomputed authoritatively here, capping the ceiling a tampered
 * client could claim to the same fixed per-round value as honest play.
 */
export function scoreTwoFAAttempt(
  content: TwoFAScenarioContent,
  submission: TwoFAAttemptSubmission
): TwoFAScoreBreakdown {
  const maxPoints = content.challenges.reduce((sum, c) => sum + c.points, 0);
  const roundScores: number[] = [];
  const reasons: string[] = [];
  let matchedCount = 0;
  let totalPoints = 0;
  let xp = 0;

  for (const challenge of content.challenges) {
    const result = submission.rounds.find((r) => r.challengeId === challenge.id);
    if (!result || !result.matched) {
      roundScores.push(0);
      reasons.push(`${challenge.service}: gagal/tidak diselesaikan`);
      continue;
    }

    const remainingSeconds = Math.min(
      challenge.timeLimitSeconds,
      Math.max(0, result.remainingSeconds)
    );
    const timeBonus = Math.floor(remainingSeconds * 3);
    const roundScore = challenge.points + timeBonus;

    roundScores.push(roundScore);
    totalPoints += roundScore;
    xp += Math.floor(roundScore * 1.5);
    matchedCount += 1;
    reasons.push(`${challenge.service}: berhasil (+${roundScore})`);
  }

  const percentage =
    content.challenges.length > 0 ? Math.round((matchedCount / content.challenges.length) * 100) : 0;

  // Finish bonus (global timer, XP only) — only awarded once every
  // challenge has actually been matched, same as the original component
  // only calling completeGame's final branch after the last round.
  if (matchedCount === content.challenges.length) {
    const cappedSeconds = Math.max(0, Math.min(300, submission.overallRemainingSeconds));
    xp += Math.floor(cappedSeconds * 2);
  }

  return {
    roundScores,
    totalPoints,
    xp,
    maxPoints,
    percentage,
    matchedCount,
    reasons,
    competencyDeltas: {
      threatRecognition: null,
      decisionAccuracy: null,
      responseReadiness: percentage,
      privacyAwareness: null,
      securityHabits: null,
    },
  };
}
