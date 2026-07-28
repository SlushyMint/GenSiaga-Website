import type {
  PasswordCheck,
  PasswordCheckRule,
  PasswordMixAttemptSubmission,
  PasswordMixScenarioContent,
  PasswordMixScoreBreakdown,
} from "./types";

// Exported so the component can drive live checklist/strength-bar feedback
// while typing, using the exact same rule evaluation as the authoritative
// server-side scoring below.
export function evaluatePasswordCheck(rule: PasswordCheckRule, password: string): boolean {
  switch (rule.type) {
    case "minLength":
      return password.length >= rule.value;
    case "regex":
      return new RegExp(rule.pattern).test(password);
    case "notInList":
      return !rule.values.includes(password.toLowerCase());
    case "noRepeatOrSequence":
      return (
        !/(.)\1{2,}/.test(password) &&
        !/(?:abc|bcd|cde|def|efg|123|234|345|456|567|678|789)/.test(password.toLowerCase())
      );
  }
}

function scoreRound(checks: PasswordCheck[], password: string): { score: number; passedIds: string[] } {
  const passed = checks.filter((check) => evaluatePasswordCheck(check.rule, password));
  return { score: passed.reduce((sum, c) => sum + c.points, 0), passedIds: passed.map((c) => c.id) };
}

/**
 * Deterministic, pure scoring for a Password Mix attempt. Re-derives each
 * round's score from the submitted passwords and the scenario's check
 * rules — a round that doesn't actually meet its minScore is scored as 0,
 * since the real UI never lets a round advance without meeting it.
 */
export function scorePasswordMixAttempt(
  content: PasswordMixScenarioContent,
  submission: PasswordMixAttemptSubmission
): PasswordMixScoreBreakdown {
  const maxPerRound = content.checks.reduce((sum, c) => sum + c.points, 0);
  const maxPoints = maxPerRound * content.rounds.length;

  const roundScores: number[] = [];
  const reasons: string[] = [];
  let rawPoints = 0;

  content.rounds.forEach((round, i) => {
    const password = submission.roundPasswords[i] ?? "";
    const { score, passedIds } = scoreRound(content.checks, password);
    const passed = score >= round.minScore;
    const awarded = passed ? score : 0;
    roundScores.push(awarded);
    rawPoints += awarded;
    reasons.push(
      passed
        ? `${round.account}: lolos (${score}/${round.minScore}, ${passedIds.length}/${content.checks.length} kriteria)`
        : `${round.account}: gagal memenuhi skor minimum (${score}/${round.minScore})`
    );
  });

  const remainingSeconds = Math.max(0, content.timeLimitSeconds - submission.responseTimeMs / 1000);
  const allRoundsPassed = roundScores.every((s) => s > 0);
  const timeBonusPoints = allRoundsPassed ? Math.floor(remainingSeconds * 2) : 0;

  // Mirrors the original component: the displayed score is the sum of round
  // scores with no time bonus baked in, while XP includes the time bonus.
  const totalPoints = rawPoints;
  const xp = Math.floor(rawPoints * 1.5) + timeBonusPoints;
  const percentage = maxPoints > 0 ? Math.round((rawPoints / maxPoints) * 100) : 0;

  return {
    roundScores,
    rawPoints,
    timeBonusPoints,
    totalPoints,
    xp,
    maxPoints,
    percentage,
    reasons,
    competencyDeltas: {
      threatRecognition: null,
      decisionAccuracy: null,
      responseReadiness: null,
      privacyAwareness: null,
      securityHabits: percentage,
    },
  };
}
