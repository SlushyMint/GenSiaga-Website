import { describe, expect, it } from "vitest";
import { computeRecommendation, type ScenarioSummary } from "./rules";

const scenarios: ScenarioSummary[] = [
  { slug: "phishing-net", title: "Phishing Net", targetCompetencies: ["threat_recognition", "decision_accuracy"] },
  { slug: "password-mix", title: "Password Mix", targetCompetencies: ["security_habits"] },
  { slug: "2fa-quest", title: "2FA Quest", targetCompetencies: ["response_readiness"] },
  { slug: "soceng-chat", title: "SocEng Chat", targetCompetencies: ["decision_accuracy"] },
];

describe("computeRecommendation", () => {
  it("recommends a baseline assessment when there is no snapshot yet", () => {
    const result = computeRecommendation(null, scenarios);
    expect(result.competencyGap).toBe("baseline_assessment");
    expect(result.recommendedScenarioSlug).toBe("phishing-net");
  });

  it("flags threat_recognition as the gap when below the threshold, regardless of decision accuracy", () => {
    const result = computeRecommendation(
      {
        threatRecognition: 40,
        decisionAccuracy: 100,
        responseReadiness: null,
        privacyAwareness: null,
        securityHabits: null,
        cyberResilienceScore: null,
      },
      scenarios
    );

    expect(result.competencyGap).toBe("threat_recognition");
    expect(result.evidence).toMatchObject({ threat_recognition: 40 });
    expect(result.recommendedScenarioSlug).toBe("phishing-net");
  });

  it("flags decision_accuracy when recognition is fine but the learner fell for the trap", () => {
    const result = computeRecommendation(
      {
        threatRecognition: 80,
        decisionAccuracy: 0,
        responseReadiness: null,
        privacyAwareness: null,
        securityHabits: null,
        cyberResilienceScore: null,
      },
      scenarios
    );

    expect(result.competencyGap).toBe("decision_accuracy");
  });

  it("a demonstrated weak spot always outranks nudging toward an untested dimension", () => {
    // decisionAccuracy (0) is below the weak threshold even though 3 other
    // dimensions have never been assessed — the real gap must win.
    const result = computeRecommendation(
      {
        threatRecognition: 90,
        decisionAccuracy: 0,
        responseReadiness: null,
        privacyAwareness: null,
        securityHabits: null,
        cyberResilienceScore: null,
      },
      scenarios
    );
    expect(result.competencyGap).toBe("decision_accuracy");
  });

  it("nudges toward an untested dimension once the measured ones are all healthy", () => {
    const result = computeRecommendation(
      {
        threatRecognition: 90,
        decisionAccuracy: 100,
        responseReadiness: null,
        privacyAwareness: null,
        securityHabits: null,
        cyberResilienceScore: null,
      },
      scenarios
    );
    expect(result.competencyGap).toBe("response_readiness");
    expect(result.recommendedScenarioSlug).toBe("2fa-quest");
  });

  it("does NOT declare mastery from a partial profile, even if the tested dimensions are perfect", () => {
    // This is a deliberate behavior change: only Phishing Net existed
    // before this migration, so "none" (mastery) only ever needed 2/5
    // dimensions. Now that other scenarios test the rest, a partial
    // profile must nudge toward completing it instead of overstating
    // mastery on 2/5 dimensions.
    const result = computeRecommendation(
      {
        threatRecognition: 100,
        decisionAccuracy: 100,
        responseReadiness: null,
        privacyAwareness: null,
        securityHabits: null,
        cyberResilienceScore: null,
      },
      scenarios
    );
    expect(result.competencyGap).not.toBe("none");
  });

  it("declares mastery only once all 5 dimensions are measured and all strong", () => {
    const result = computeRecommendation(
      {
        threatRecognition: 90,
        decisionAccuracy: 100,
        responseReadiness: 85,
        privacyAwareness: 80,
        securityHabits: 95,
        cyberResilienceScore: 90,
      },
      scenarios
    );
    expect(result.competencyGap).toBe("none");
    expect(result.recommendedDifficulty).toBe("intermediate");
  });

  it("falls back to general practice on the weakest dimension when all 5 are measured but not all mastered", () => {
    const result = computeRecommendation(
      {
        threatRecognition: 70,
        decisionAccuracy: 100,
        responseReadiness: 65,
        privacyAwareness: 90,
        securityHabits: 75,
        cyberResilienceScore: 80,
      },
      scenarios
    );
    expect(result.competencyGap).toBe("general_practice");
    expect(result.evidence).toMatchObject({ response_readiness: 65 });
  });
});
