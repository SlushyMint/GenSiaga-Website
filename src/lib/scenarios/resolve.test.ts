import { describe, expect, it } from "vitest";
import { pickVariant, type ScenarioVariantRow } from "./resolve";

function row(overrides: Partial<ScenarioVariantRow<{ x: number }>>): ScenarioVariantRow<{ x: number }> {
  return { id: "id", slug: "slug", version: 1, difficulty: "beginner", content: { x: 0 }, ...overrides };
}

describe("pickVariant", () => {
  it("returns null for an empty row list", () => {
    expect(pickVariant([], "beginner")).toBeNull();
  });

  it("collapses to the highest version per slug before picking", () => {
    const rows = [
      row({ id: "a1", slug: "a", version: 1, content: { x: 1 } }),
      row({ id: "a2", slug: "a", version: 2, content: { x: 2 } }),
    ];
    const result = pickVariant(rows, "beginner");
    expect(result?.id).toBe("a2");
  });

  it("prefers the requested tier when available", () => {
    const rows = [
      row({ id: "b1", slug: "b1", difficulty: "beginner" }),
      row({ id: "i1", slug: "i1", difficulty: "intermediate" }),
    ];
    const result = pickVariant(rows, "intermediate");
    expect(result?.id).toBe("i1");
  });

  it("falls back down toward beginner when the requested tier has no content", () => {
    const rows = [row({ id: "b1", slug: "b1", difficulty: "beginner" })];
    const result = pickVariant(rows, "advanced");
    expect(result?.id).toBe("b1");
  });

  it("never escalates to a harder tier than requested", () => {
    const rows = [
      row({ id: "b1", slug: "b1", difficulty: "beginner" }),
      row({ id: "adv1", slug: "adv1", difficulty: "advanced" }),
    ];
    const result = pickVariant(rows, "beginner");
    expect(result?.id).toBe("b1");
  });

  it("picks uniformly at random among same-tier candidates", () => {
    const rows = [
      row({ id: "b1", slug: "b1", difficulty: "beginner" }),
      row({ id: "b2", slug: "b2", difficulty: "beginner" }),
    ];
    // Deterministic injected random: 0 -> first candidate, ~1 -> last.
    expect(pickVariant(rows, "beginner", () => 0)?.id).toBe("b1");
    expect(pickVariant(rows, "beginner", () => 0.9999)?.id).toBe("b2");
  });

  it("returns null when no row matches any tier at or below the requested one", () => {
    const rows = [row({ id: "adv1", slug: "adv1", difficulty: "advanced" })];
    const result = pickVariant(rows, "beginner");
    expect(result).toBeNull();
  });
});
