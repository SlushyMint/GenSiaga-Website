import { describe, expect, it } from "vitest";
import { scoreTwoFAAttempt } from "./twoFA";
import type { TwoFAScenarioContent } from "./types";

const content: TwoFAScenarioContent = {
  challenges: [
    { id: 1, title: "t1", description: "", service: "Gmail", icon: "", otpLength: 6, timeLimitSeconds: 30, points: 100 },
    { id: 2, title: "t2", description: "", service: "BCA", icon: "", otpLength: 6, timeLimitSeconds: 20, points: 150 },
  ],
};

describe("scoreTwoFAAttempt", () => {
  it("awards points plus time bonus for a matched round, folding bonus into score and XP", () => {
    const result = scoreTwoFAAttempt(content, {
      rounds: [
        { challengeId: 1, matched: true, remainingSeconds: 20 },
        { challengeId: 2, matched: false, remainingSeconds: 0 },
      ],
      overallRemainingSeconds: 0,
    });

    // round 1: 100 + floor(20*3)=60 -> 160; xp = floor(160*1.5) = 240
    expect(result.roundScores).toEqual([160, 0]);
    expect(result.totalPoints).toBe(160);
    expect(result.xp).toBe(240);
    expect(result.matchedCount).toBe(1);
  });

  it("clamps remainingSeconds to the challenge's own time limit (defensive against tampering)", () => {
    const result = scoreTwoFAAttempt(content, {
      rounds: [{ challengeId: 1, matched: true, remainingSeconds: 9999 }],
      overallRemainingSeconds: 0,
    });
    // remainingSeconds capped to 30 -> bonus floor(30*3)=90 -> roundScore 190
    expect(result.roundScores[0]).toBe(190);
  });

  it("adds a finish bonus to XP only when every challenge is matched", () => {
    const result = scoreTwoFAAttempt(content, {
      rounds: [
        { challengeId: 1, matched: true, remainingSeconds: 0 },
        { challengeId: 2, matched: true, remainingSeconds: 0 },
      ],
      overallRemainingSeconds: 10,
    });
    const withoutFinishBonus = scoreTwoFAAttempt(content, {
      rounds: [
        { challengeId: 1, matched: true, remainingSeconds: 0 },
        { challengeId: 2, matched: true, remainingSeconds: 0 },
      ],
      overallRemainingSeconds: 0,
    });
    expect(result.totalPoints).toBe(withoutFinishBonus.totalPoints);
    expect(result.xp).toBe(withoutFinishBonus.xp + Math.floor(10 * 2));
  });

  it("sets responseReadiness to the percentage of matched rounds and leaves other dimensions null", () => {
    const result = scoreTwoFAAttempt(content, {
      rounds: [{ challengeId: 1, matched: true, remainingSeconds: 0 }],
      overallRemainingSeconds: 0,
    });
    expect(result.competencyDeltas.responseReadiness).toBe(50);
    expect(result.competencyDeltas.securityHabits).toBeNull();
  });
});
