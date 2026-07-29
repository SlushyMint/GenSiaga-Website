import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    OLLAMA_BASE_URL: "http://localhost:11434",
    OLLAMA_MODEL: "qwen2.5:7b",
  },
}));

const { rewriteDebrief } = await import("./debrief");

const items = [
  { label: "Domain palsu", explanation: "Domain pengirim bukan domain resmi bank." },
  { label: "Link shortener", explanation: "Bank resmi tidak pernah memakai URL shortener." },
];

describe("rewriteDebrief", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the trimmed model response on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ response: "  Kamu melewatkan dua tanda penting kali ini.  " }),
      })
    );

    expect(await rewriteDebrief(items)).toBe("Kamu melewatkan dua tanda penting kali ini.");
  });

  it("returns null without calling the model when there is nothing missed", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    expect(await rewriteDebrief([])).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns null on a non-200 response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    expect(await rewriteDebrief(items)).toBeNull();
  });

  it("returns null on a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    expect(await rewriteDebrief(items)).toBeNull();
  });

  it("returns null when the model response is empty", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: "   " }) }));
    expect(await rewriteDebrief(items)).toBeNull();
  });

  it("returns null when the model response is implausibly long", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: "x".repeat(900) }) }));
    expect(await rewriteDebrief(items)).toBeNull();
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
    expect(await rewriteDebrief(items)).toBeNull();
  });
});
