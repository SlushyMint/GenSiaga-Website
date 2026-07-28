import { describe, expect, it } from "vitest";
import { scorePasswordMixAttempt } from "./passwordMix";
import type { PasswordMixScenarioContent } from "./types";

const content: PasswordMixScenarioContent = {
  timeLimitSeconds: 90,
  checks: [
    { id: "length8", label: "8+ chars", points: 30, tip: "", rule: { type: "minLength", value: 8 } },
    { id: "uppercase", label: "uppercase", points: 25, tip: "", rule: { type: "regex", pattern: "[A-Z]" } },
    {
      id: "no_common",
      label: "not common",
      points: 30,
      tip: "",
      rule: { type: "notInList", values: ["password", "123456"] },
    },
    { id: "no_sequence", label: "no sequence", points: 30, tip: "", rule: { type: "noRepeatOrSequence" } },
  ],
  rounds: [
    { id: 1, scenario: "s1", account: "Instagram", hint: "", minScore: 55, icon: "" },
    { id: 2, scenario: "s2", account: "Gmail", hint: "", minScore: 85, icon: "" },
  ],
};

describe("scorePasswordMixAttempt", () => {
  it("awards full round score and time bonus when every round clears its minScore instantly", () => {
    const result = scorePasswordMixAttempt(content, {
      roundPasswords: ["Strongpass1", "Strongpass1"],
      responseTimeMs: 0,
    });

    // Strongpass1: minLength(30) + uppercase(25) + no_common(30) + no_sequence(30) = 115
    expect(result.roundScores).toEqual([115, 115]);
    expect(result.rawPoints).toBe(230);
    expect(result.timeBonusPoints).toBe(180); // floor(90 * 2)
    expect(result.totalPoints).toBe(230); // time bonus is XP-only, mirrors original
    expect(result.xp).toBe(Math.floor(230 * 1.5) + 180);
  });

  it("scores a round as zero when the submitted password doesn't meet that round's minScore", () => {
    const result = scorePasswordMixAttempt(content, {
      roundPasswords: ["aaa", "Strongpass1"],
      responseTimeMs: 5000,
    });

    expect(result.roundScores[0]).toBe(0);
    expect(result.timeBonusPoints).toBe(0); // not all rounds passed
  });

  it("is deterministic", () => {
    const submission = { roundPasswords: ["abc123", "Str0ng!Pass"], responseTimeMs: 12_000 };
    expect(scorePasswordMixAttempt(content, submission)).toEqual(scorePasswordMixAttempt(content, submission));
  });

  it("computes security_habits as the percentage of max achievable points", () => {
    const result = scorePasswordMixAttempt(content, {
      roundPasswords: ["Strongpass1", "Strongpass1"],
      responseTimeMs: 0,
    });
    // maxPerRound = 30+25+30+30 = 115, maxPoints = 230, rawPoints = 230 -> 100%
    expect(result.competencyDeltas.securityHabits).toBe(100);
    expect(result.competencyDeltas.threatRecognition).toBeNull();
  });
});
