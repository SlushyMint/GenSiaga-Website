import { describe, expect, it } from "vitest";
import { scorePhishingNetAttempt } from "./phishingNet";
import type { PhishingScenarioContent } from "./types";

const narrative: PhishingScenarioContent["narrative"] = {
  senderName: "Test Sender",
  senderInitial: "T",
  subject: "Test Subject",
  dateLabel: "1 Jan 2025",
  bodyIntroLines: ["intro"],
  afterGrammarText: "after",
  ctaText: "CTA",
  disclaimerText: "disclaimer",
  signatureLines: ["line"],
};

const content: PhishingScenarioContent = {
  timeLimitSeconds: 60,
  narrative,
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

const privacyTaggedContent: PhishingScenarioContent = {
  ...content,
  warningSigns: [
    ...content.warningSigns,
    { id: "data_request", label: "reply with your OTP", explanation: "...", points: 130, competency: "privacy_awareness" },
  ],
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
    // The 1 hint used now costs the default penalty (25) before XP.
    expect(result.penaltyPoints).toBe(25);
    expect(result.xp).toBe(Math.floor((370 - 25) * 1.5));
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

  it("deducts a clicked decoy's penalty from points and xp, floored at zero", () => {
    const withDecoys: PhishingScenarioContent = {
      ...content,
      decoys: [
        { id: "footer", label: "alamat kantor", explanation: "...", penalty: 50 },
        { id: "logo", label: "logo resmi", explanation: "...", penalty: 40 },
      ],
    };

    const result = scorePhishingNetAttempt(withDecoys, {
      selectedIndicatorIds: ["domain", "footer"], // one real (150), one decoy (-50)
      trapTriggered: false,
      responseTimeMs: 60_000,
      hintsUsed: 0,
    });

    expect(result.penaltyPoints).toBe(50);
    expect(result.totalPoints).toBe(100); // 150 - 50, no time bonus
    expect(result.xp).toBe(Math.floor(100 * 1.5));
    expect(result.incorrectIndicatorIds).toEqual(["footer"]);
  });

  it("never lets penalties push the score negative", () => {
    const withDecoys: PhishingScenarioContent = {
      ...content,
      decoys: [{ id: "footer", label: "alamat kantor", explanation: "...", penalty: 500 }],
    };

    const result = scorePhishingNetAttempt(withDecoys, {
      selectedIndicatorIds: ["grammar", "footer"], // 80 earned, 500 penalty
      trapTriggered: false,
      responseTimeMs: 60_000,
      hintsUsed: 0,
    });

    expect(result.totalPoints).toBe(0);
    expect(result.xp).toBe(0);
  });

  it("charges for hints using the scenario's hintPenalty (or the default)", () => {
    const withHintCost: PhishingScenarioContent = { ...content, hintPenalty: 30 };

    const result = scorePhishingNetAttempt(withHintCost, {
      selectedIndicatorIds: ["domain"],
      trapTriggered: false,
      responseTimeMs: 60_000,
      hintsUsed: 2,
    });

    expect(result.penaltyPoints).toBe(60);
    expect(result.totalPoints).toBe(90); // 150 - 60
  });

  it("makes threatRecognition precision-aware: clicking everything scores badly, not 100%", () => {
    const withDecoys: PhishingScenarioContent = {
      ...content,
      decoys: [
        { id: "d1", label: "d1", explanation: "...", penalty: 40 },
        { id: "d2", label: "d2", explanation: "...", penalty: 40 },
        { id: "d3", label: "d3", explanation: "...", penalty: 40 },
        { id: "d4", label: "d4", explanation: "...", penalty: 40 },
      ],
    };

    const clickEverything = scorePhishingNetAttempt(withDecoys, {
      selectedIndicatorIds: ["domain", "urgency", "link", "greeting", "grammar", "d1", "d2", "d3", "d4"],
      trapTriggered: false,
      responseTimeMs: 30_000,
      hintsUsed: 0,
    });
    // 5 found - 4 wrong = 1 of 5 -> 20%, instead of the old recall-only 100%.
    expect(clickEverything.competencyDeltas.threatRecognition).toBe(20);

    const clean = scorePhishingNetAttempt(withDecoys, {
      selectedIndicatorIds: ["domain", "urgency", "link", "greeting", "grammar"],
      trapTriggered: false,
      responseTimeMs: 30_000,
      hintsUsed: 0,
    });
    expect(clean.competencyDeltas.threatRecognition).toBe(100);
  });

  it("leaves privacyAwareness null when no sign in the scenario is privacy-tagged (v1 content)", () => {
    const result = scorePhishingNetAttempt(content, {
      selectedIndicatorIds: ["domain", "urgency", "link", "greeting", "grammar"],
      trapTriggered: false,
      responseTimeMs: 0,
      hintsUsed: 0,
    });

    expect(result.competencyDeltas.privacyAwareness).toBeNull();
    expect(result.competencyDeltas.threatRecognition).toBe(100);
  });

  it("derives privacyAwareness only from privacy-tagged signs, independent of threat_recognition", () => {
    const result = scorePhishingNetAttempt(privacyTaggedContent, {
      selectedIndicatorIds: ["domain", "urgency", "link", "greeting", "grammar"], // all 5 threat signs, 0 privacy signs
      trapTriggered: false,
      responseTimeMs: 0,
      hintsUsed: 0,
    });

    expect(result.competencyDeltas.threatRecognition).toBe(100); // 5/5 threat signs
    expect(result.competencyDeltas.privacyAwareness).toBe(0); // 0/1 privacy signs
  });

  it("credits privacyAwareness when the privacy-tagged sign is found", () => {
    const result = scorePhishingNetAttempt(privacyTaggedContent, {
      selectedIndicatorIds: ["domain", "data_request"],
      trapTriggered: false,
      responseTimeMs: 0,
      hintsUsed: 0,
    });

    expect(result.competencyDeltas.privacyAwareness).toBe(100); // 1/1 privacy signs
    expect(result.competencyDeltas.threatRecognition).toBe(20); // 1/5 threat signs
    expect(result.rawPoints).toBe(150 + 130);
  });
});
