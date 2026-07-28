import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecommendationResult } from "./rules";

vi.mock("@/lib/env", () => ({
  env: {
    OLLAMA_BASE_URL: "http://localhost:11434",
    OLLAMA_MODEL: "qwen2.5:7b",
  },
}));

const { enrichExplanation } = await import("./aiExplain");

const recommendation: RecommendationResult = {
  competencyGap: "threat_recognition",
  evidence: { threat_recognition: 40, threshold: 60 },
  explanation: "Kemampuan mengenali ancaman kamu masih di 40% (di bawah 60%).",
  recommendedDifficulty: "beginner",
  confidence: 0.9,
  recommendedScenarioSlug: "phishing-net",
};

describe("enrichExplanation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the trimmed model response on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ response: "  Terus semangat belajar mengenali ancaman phishing!  " }),
      })
    );

    const result = await enrichExplanation(recommendation);
    expect(result).toBe("Terus semangat belajar mengenali ancaman phishing!");
  });

  it("returns null on a non-200 response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    const result = await enrichExplanation(recommendation);
    expect(result).toBeNull();
  });

  it("returns null on a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED"))
    );

    const result = await enrichExplanation(recommendation);
    expect(result).toBeNull();
  });

  it("returns null when the model response is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: "   " }) })
    );

    const result = await enrichExplanation(recommendation);
    expect(result).toBeNull();
  });

  it("returns null when the model response is implausibly long", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: "x".repeat(500) }) })
    );

    const result = await enrichExplanation(recommendation);
    expect(result).toBeNull();
  });

  it("returns null when the request is aborted (simulated timeout)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        const err = new Error("This operation was aborted");
        err.name = "AbortError";
        return Promise.reject(err);
      })
    );

    const result = await enrichExplanation(recommendation);
    expect(result).toBeNull();
  });
});
