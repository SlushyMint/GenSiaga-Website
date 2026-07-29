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
    // No share_request rounds in this scenario, so those dimensions must
    // stay unassessed rather than be credited.
    expect(result.competencyDeltas.decisionAccuracy).toBeNull();
    expect(result.competencyDeltas.privacyAwareness).toBeNull();
  });
});

const shareContent: TwoFAScenarioContent = {
  challenges: [
    { id: 1, title: "t1", description: "", service: "Gmail", icon: "", otpLength: 6, timeLimitSeconds: 30, points: 100 },
    {
      id: 2,
      title: "scam",
      description: "",
      service: "WhatsApp",
      icon: "",
      otpLength: 6,
      timeLimitSeconds: 20,
      points: 200,
      kind: "share_request",
      requestSender: "+62 812-0000-1111",
      requestMessage: "Halo, ini admin. Kirim kode OTP-nya ya.",
      requestExplanation: "Tidak ada layanan resmi yang meminta kode OTP.",
    },
  ],
};

describe("scoreTwoFAAttempt — share_request rounds", () => {
  it("awards the round for refusing, with no time bonus", () => {
    const result = scoreTwoFAAttempt(shareContent, {
      rounds: [
        { challengeId: 1, matched: true, remainingSeconds: 0 },
        { challengeId: 2, matched: false, remainingSeconds: 15, shared: false },
      ],
      overallRemainingSeconds: 0,
    });

    expect(result.roundScores).toEqual([100, 200]); // flat points, no bonus on the refusal
    expect(result.matchedCount).toBe(2);
    expect(result.sharedCount).toBe(0);
  });

  it("scores zero and records the mistake when the code is handed over", () => {
    const result = scoreTwoFAAttempt(shareContent, {
      rounds: [
        { challengeId: 1, matched: true, remainingSeconds: 0 },
        { challengeId: 2, matched: false, remainingSeconds: 10, shared: true },
      ],
      overallRemainingSeconds: 0,
    });

    expect(result.roundScores).toEqual([100, 0]);
    expect(result.sharedCount).toBe(1);
    expect(result.competencyDeltas.privacyAwareness).toBe(0);
    expect(result.competencyDeltas.decisionAccuracy).toBe(0);
  });

  it("treats never answering a share request as failing to refuse", () => {
    const result = scoreTwoFAAttempt(shareContent, {
      rounds: [{ challengeId: 1, matched: true, remainingSeconds: 0 }],
      overallRemainingSeconds: 0,
    });

    expect(result.roundScores).toEqual([100, 0]);
    expect(result.sharedCount).toBe(0); // never actively shared...
    expect(result.competencyDeltas.privacyAwareness).toBe(0); // ...but the safe action wasn't taken
  });

  it("keeps the two round kinds on separate competencies", () => {
    // Fails the typing round, refuses the scam round: readiness should be
    // 0 while privacy/decision are 100 — being slow doesn't make you
    // gullible, and refusing quickly isn't 'readiness'.
    const result = scoreTwoFAAttempt(shareContent, {
      rounds: [
        { challengeId: 1, matched: false, remainingSeconds: 0 },
        { challengeId: 2, matched: false, remainingSeconds: 5, shared: false },
      ],
      overallRemainingSeconds: 0,
    });

    expect(result.competencyDeltas.responseReadiness).toBe(0);
    expect(result.competencyDeltas.privacyAwareness).toBe(100);
    expect(result.competencyDeltas.decisionAccuracy).toBe(100);
  });
});
