import { describe, expect, it } from "vitest";
import { scoreSocEngAttempt } from "./socEng";
import type { SocEngScenarioContent } from "./types";

const content: SocEngScenarioContent = {
  timeLimitSeconds: 90,
  startNode: "start",
  winPoints: 350,
  nodes: [
    {
      id: "start",
      messages: [],
      options: [
        { text: "install it", nextNode: "lose_apk", action: "lose" },
        { text: "ask why", nextNode: "ask_why_apk" },
        { text: "block", nextNode: "win_block", action: "win" },
      ],
    },
    {
      id: "ask_why_apk",
      messages: [],
      options: [
        { text: "install anyway", nextNode: "lose_apk", action: "lose" },
        { text: "block now", nextNode: "win_block", action: "win" },
      ],
    },
    { id: "win_block", messages: [], options: [] },
    { id: "lose_apk", messages: [], options: [] },
  ],
};

describe("scoreSocEngAttempt", () => {
  it("wins with full points and time bonus when the choice sequence ends at a win action", () => {
    const result = scoreSocEngAttempt(content, {
      choiceSequence: [{ atNode: "start", chosenOptionIndex: 2 }],
      remainingSeconds: 30,
    });

    expect(result.outcome).toBe("win");
    expect(result.totalPoints).toBe(350);
    expect(result.timeBonusPoints).toBe(60); // floor(30*2)
    expect(result.xp).toBe(410);
    expect(result.competencyDeltas.decisionAccuracy).toBe(100);
  });

  it("loses with zero points when the choice sequence ends at a lose action, ignoring client-claimed time", () => {
    const result = scoreSocEngAttempt(content, {
      choiceSequence: [{ atNode: "start", chosenOptionIndex: 0 }],
      remainingSeconds: 30,
    });

    expect(result.outcome).toBe("lose");
    expect(result.totalPoints).toBe(0);
    expect(result.competencyDeltas.decisionAccuracy).toBe(0);
  });

  it("replays a multi-step path correctly", () => {
    const result = scoreSocEngAttempt(content, {
      choiceSequence: [
        { atNode: "start", chosenOptionIndex: 1 },
        { atNode: "ask_why_apk", chosenOptionIndex: 1 },
      ],
      remainingSeconds: 10,
    });

    expect(result.outcome).toBe("win");
    expect(result.totalPoints).toBe(350);
  });

  it("treats a tampered/out-of-order choice sequence as a loss instead of trusting it", () => {
    const result = scoreSocEngAttempt(content, {
      choiceSequence: [{ atNode: "ask_why_apk", chosenOptionIndex: 1 }], // skips 'start'
      remainingSeconds: 30,
    });

    expect(result.outcome).toBe("lose");
    expect(result.totalPoints).toBe(0);
  });

  it("treats an incomplete sequence (never reaches a terminal action) as a loss", () => {
    const result = scoreSocEngAttempt(content, {
      choiceSequence: [{ atNode: "start", chosenOptionIndex: 1 }],
      remainingSeconds: 30,
    });

    expect(result.outcome).toBe("lose");
  });
});
