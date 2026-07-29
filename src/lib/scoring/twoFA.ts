import type { TwoFAAttemptSubmission, TwoFAScenarioContent, TwoFAScoreBreakdown } from "./types";

/**
 * Deterministic scoring for a 2FA Quest attempt.
 *
 * Two round kinds (see TwoFAChallenge.kind):
 *  - "entry" (default): memorize the OTP and type it back. Tests reacting
 *    correctly under time pressure -> response_readiness.
 *  - "share_request": a message asks you to hand over the code that just
 *    arrived. Refusing is correct. This is a judgment call about who may
 *    ever see an OTP, so it maps to decision_accuracy + privacy_awareness,
 *    NOT response_readiness — being fast at giving a scammer your code is
 *    not readiness.
 *
 * A dimension stays null when the scenario contains no rounds of the kind
 * that measures it, so a scenario is never credited for something it
 * didn't actually test.
 *
 * Trust boundary, unchanged from before: the OTP is ephemeral client-side
 * randomness, so `matched` (and likewise `shared`) is a client-reported
 * signal the server cannot re-derive. Everything derivable from scenario
 * content — points, time bonus, XP — is still recomputed here, capping the
 * ceiling a tampered client can claim to what honest play would earn.
 */
export function scoreTwoFAAttempt(
  content: TwoFAScenarioContent,
  submission: TwoFAAttemptSubmission
): TwoFAScoreBreakdown {
  const maxPoints = content.challenges.reduce((sum, c) => sum + c.points, 0);
  const roundScores: number[] = [];
  const reasons: string[] = [];
  let matchedCount = 0;
  let sharedCount = 0;
  let totalPoints = 0;
  let xp = 0;

  // Per-kind tallies so each competency reflects only the rounds that
  // actually tested it.
  let entryTotal = 0;
  let entryCorrect = 0;
  let shareTotal = 0;
  let shareCorrect = 0;

  for (const challenge of content.challenges) {
    const kind = challenge.kind ?? "entry";
    const result = submission.rounds.find((r) => r.challengeId === challenge.id);

    if (kind === "share_request") {
      shareTotal += 1;
      // No response at all (ran out of time) counts as not-refused: the
      // safe action was never taken.
      const refused = result ? result.shared === false : false;

      if (!refused) {
        roundScores.push(0);
        if (result?.shared) sharedCount += 1;
        reasons.push(
          result?.shared
            ? `${challenge.service}: kode OTP diserahkan ke penipu`
            : `${challenge.service}: tidak sempat menolak permintaan kode`
        );
        continue;
      }

      // Refusing is the whole test — no time bonus, since hesitating before
      // refusing is not a mistake worth punishing.
      shareCorrect += 1;
      matchedCount += 1;
      roundScores.push(challenge.points);
      totalPoints += challenge.points;
      xp += Math.floor(challenge.points * 1.5);
      reasons.push(`${challenge.service}: menolak membagikan kode (+${challenge.points})`);
      continue;
    }

    entryTotal += 1;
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
    entryCorrect += 1;
    reasons.push(`${challenge.service}: berhasil (+${roundScore})`);
  }

  const percentage =
    content.challenges.length > 0 ? Math.round((matchedCount / content.challenges.length) * 100) : 0;

  // Finish bonus (global timer, XP only) — only awarded once every
  // challenge has been handled correctly, same as the original component
  // only calling completeGame's final branch after the last round.
  if (matchedCount === content.challenges.length) {
    const cappedSeconds = Math.max(0, Math.min(300, submission.overallRemainingSeconds));
    xp += Math.floor(cappedSeconds * 2);
  }

  const sharePct = shareTotal > 0 ? Math.round((shareCorrect / shareTotal) * 100) : null;

  return {
    roundScores,
    totalPoints,
    xp,
    maxPoints,
    percentage,
    matchedCount,
    sharedCount,
    reasons,
    competencyDeltas: {
      threatRecognition: null,
      decisionAccuracy: sharePct,
      responseReadiness: entryTotal > 0 ? Math.round((entryCorrect / entryTotal) * 100) : null,
      privacyAwareness: sharePct,
      securityHabits: null,
    },
  };
}
