import { describe, expect, it } from "vitest";
import { scorePhishingNetAttempt } from "./phishingNet";
import type { PhishingScenarioContent } from "./types";

const content: PhishingScenarioContent = {
  timeLimitSeconds: 60,
  warningSigns: [
    { id: "domain", label: "fake domain", explanation: "...", points: 150 },
    { id: "urgency", label: "urgency", explanation: "...", points: 120 },
    { id: "link", label: "shortlink", explanation: "...", points: 150 },
    { id: "greeting", label: "generic greeting", explanation: "...", points: 100 },
    { id: "grammar", label: "bad grammar", explanation: "...", points: 80 },
  ],
  trapAction: { id: "fake_cta_click", description: "clicked the fake CTA", failsScenario: true },
  inbox: [],
};

describe("scorePhishingNetAttempt", () => {
  it("awards full points and max time bonus for finding everything instantly without falling for the trap", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: ["domain", "urgency", "link", "greeting", "grammar"],
      trapTriggered: false,
      responseTimeMs: 0,
      hintsUsed: 0,
    });

    expect(result.rawPoints).toBe(600);
    expect(result.maxPoints).toBe(600);
    expect(result.percentage).toBe(100);
    expect(result.timeBonusPoints).toBe(120); // floor(60 * 2)
    expect(result.totalPoints).toBe(720);
    expect(result.xp).toBe(Math.floor(600 * 1.5) + 120);
    expect(result.missedIndicatorIds).toEqual([]);
    expect(result.competencyDeltas.threatRecognition).toBe(100);
    expect(result.competencyDeltas.decisionAccuracy).toBe(100);
  });

  it("gives zero xp and zero decision accuracy when the trap is triggered, but still credits flags found beforehand", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: ["domain", "urgency"],
      trapTriggered: true,
      responseTimeMs: 10_000,
      hintsUsed: 0,
    });

    expect(result.rawPoints).toBe(270); // 150 + 120
    expect(result.timeBonusPoints).toBe(0);
    expect(result.xp).toBe(0);
    expect(result.trapTriggered).toBe(true);
    expect(result.competencyDeltas.decisionAccuracy).toBe(0);
    expect(result.competencyDeltas.threatRecognition).toBe(40); // 2/5 = 40%
  });

  it("gives partial credit and zero time bonus on timeout without a trap", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: ["domain", "urgency", "greeting"],
      trapTriggered: false,
      responseTimeMs: 60_000,
      hintsUsed: 1,
    });

    expect(result.timeBonusPoints).toBe(0);
    expect(result.rawPoints).toBe(370); // 150 + 120 + 100
    expect(result.xp).toBe(Math.floor(370 * 1.5));
    expect(result.competencyDeltas.decisionAccuracy).toBe(100);
  });

  it("ignores indicator ids that don't belong to this scenario (defensive against tampered input)", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: ["domain", "not-a-real-flag"],
      trapTriggered: false,
      responseTimeMs: 5000,
      hintsUsed: 0,
    });

    expect(result.correctIndicatorIds).toEqual(["domain"]);
    expect(result.incorrectIndicatorIds).toEqual(["not-a-real-flag"]);
    expect(result.rawPoints).toBe(150);
  });

  it("never awards a negative time bonus when response time exceeds the limit", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: [],
      trapTriggered: false,
      responseTimeMs: 999_000,
      hintsUsed: 0,
    });

    expect(result.timeBonusPoints).toBe(0);
    expect(result.rawPoints).toBe(0);
    expect(result.percentage).toBe(0);
  });

  it("is deterministic: identical input always produces identical output", () => {
    const submission = {
      selectedIndicatorIds: ["domain", "grammar"],
      trapTriggered: false,
      responseTimeMs: 23_000,
      hintsUsed: 2,
    };

    const first = scorePhishingNetAttempt(content, submission);
    const second = scorePhishingNetAttempt(content, submission);

    expect(first).toEqual(second);
  });
});
