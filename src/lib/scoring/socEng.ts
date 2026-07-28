import type { SocEngAttemptSubmission, SocEngScenarioContent, SocEngScoreBreakdown } from "./types";

/**
 * Deterministic scoring for a SocEng Chat attempt. Unlike 2FA Quest, the
 * outcome here is fully server-verifiable: the client submits the sequence
 * of option choices and this function independently replays the dialogue
 * tree from scenario content to determine the real terminal outcome — the
 * client's claimed result is never trusted.
 */
export function scoreSocEngAttempt(
  content: SocEngScenarioContent,
  submission: SocEngAttemptSubmission
): SocEngScoreBreakdown {
  const nodesById = new Map(content.nodes.map((n) => [n.id, n]));
  const reasons: string[] = [];

  let currentNodeId = content.startNode;
  let outcome: "win" | "lose" = "lose";
  let reachedTerminal = false;

  for (const choice of submission.choiceSequence) {
    const node = nodesById.get(currentNodeId);
    if (!node || choice.atNode !== currentNodeId) {
      reasons.push("Urutan pilihan tidak valid — dianggap gagal.");
      break;
    }

    const option = node.options[choice.chosenOptionIndex];
    if (!option) {
      reasons.push("Pilihan di luar jangkauan — dianggap gagal.");
      break;
    }

    reasons.push(`Di node "${currentNodeId}": memilih "${option.text}"`);

    if (option.action) {
      outcome = option.action;
      reachedTerminal = true;
      break;
    }

    currentNodeId = option.nextNode;
  }

  if (!reachedTerminal) {
    reasons.push("Tidak mencapai simpulan (percakapan belum selesai) — dianggap gagal.");
  }

  const remainingSeconds = Math.max(0, Math.min(content.timeLimitSeconds, submission.remainingSeconds));
  const timeBonusPoints = outcome === "win" ? Math.floor(remainingSeconds * 2) : 0;
  // Mirrors the original component: the displayed score is the flat win
  // reward with no time bonus baked in, while XP includes the time bonus.
  const totalPoints = outcome === "win" ? content.winPoints : 0;
  const xp = totalPoints + timeBonusPoints;

  return {
    outcome,
    totalPoints,
    xp,
    timeBonusPoints,
    reasons,
    competencyDeltas: {
      threatRecognition: null,
      decisionAccuracy: outcome === "win" ? 100 : 0,
      responseReadiness: null,
      privacyAwareness: null,
      securityHabits: null,
    },
  };
}
