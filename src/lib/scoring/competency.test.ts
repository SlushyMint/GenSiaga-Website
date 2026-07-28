import { describe, expect, it } from "vitest";
import { CRS_WEIGHTS, mergeCompetencySnapshot } from "./competency";
import type { CompetencyDeltas } from "./types";

describe("mergeCompetencySnapshot", () => {
  it("stores measured dimensions and leaves untested ones null when there is no prior snapshot", () => {
    const deltas: CompetencyDeltas = {
      threatRecognition: 80,
      decisionAccuracy: 100,
      responseReadiness: null,
      privacyAwareness: null,
      securityHabits: null,
    };

    const result = mergeCompetencySnapshot(null, deltas);

    expect(result.threatRecognition).toBe(80);
    expect(result.decisionAccuracy).toBe(100);
    expect(result.responseReadiness).toBeNull();
    expect(result.privacyAwareness).toBeNull();
    expect(result.securityHabits).toBeNull();
    // Not all 5 dimensions assessed yet -> no composite score, ever.
    expect(result.cyberResilienceScore).toBeNull();
  });

  it("carries forward previously assessed dimensions that this attempt didn't test", () => {
    const previous = {
      threatRecognition: 60,
      decisionAccuracy: 70,
      responseReadiness: 50,
      privacyAwareness: 40,
      securityHabits: 30,
      cyberResilienceScore: 55,
    };
    const deltas: CompetencyDeltas = {
      threatRecognition: 100,
      decisionAccuracy: null,
      responseReadiness: null,
      privacyAwareness: null,
      securityHabits: null,
    };

    const result = mergeCompetencySnapshot(previous, deltas);

    expect(result.threatRecognition).toBe(80); // rolling average of 60 and 100
    expect(result.decisionAccuracy).toBe(70); // carried forward unchanged
    expect(result.responseReadiness).toBe(50);
    expect(result.privacyAwareness).toBe(40);
    expect(result.securityHabits).toBe(30);
  });

  it("computes the Cyber Resilience Score only once all five dimensions have real values", () => {
    const previous = {
      threatRecognition: 80,
      decisionAccuracy: 90,
      responseReadiness: 70,
      privacyAwareness: null,
      securityHabits: null,
      cyberResilienceScore: null,
    };
    const deltas: CompetencyDeltas = {
      threatRecognition: null,
      decisionAccuracy: null,
      responseReadiness: null,
      privacyAwareness: 60,
      securityHabits: 50,
    };

    const result = mergeCompetencySnapshot(previous, deltas);

    const expected = Math.round(
      80 * CRS_WEIGHTS.threatRecognition +
        90 * CRS_WEIGHTS.decisionAccuracy +
        70 * CRS_WEIGHTS.responseReadiness +
        60 * CRS_WEIGHTS.privacyAwareness +
        50 * CRS_WEIGHTS.securityHabits
    );

    expect(result.cyberResilienceScore).toBe(expected);
  });

  it("never stores only the overall score -- component dimensions are always present alongside it", () => {
    const deltas: CompetencyDeltas = {
      threatRecognition: 100,
      decisionAccuracy: 100,
      responseReadiness: 100,
      privacyAwareness: 100,
      securityHabits: 100,
    };

    const result = mergeCompetencySnapshot(null, deltas);

    expect(result.cyberResilienceScore).toBe(100);
    expect(result.threatRecognition).toBe(100);
    expect(result.decisionAccuracy).toBe(100);
    expect(result.responseReadiness).toBe(100);
    expect(result.privacyAwareness).toBe(100);
    expect(result.securityHabits).toBe(100);
  });
});
