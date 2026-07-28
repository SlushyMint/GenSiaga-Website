import { describe, expect, it } from "vitest";
import { generateJoinCode } from "./joinCode";

describe("generateJoinCode", () => {
  it("produces an 8-character code", () => {
    expect(generateJoinCode()).toHaveLength(8);
  });

  it("only uses the ambiguity-excluded charset (no 0/O/1/I/L, uppercase only)", () => {
    for (let i = 0; i < 50; i++) {
      expect(generateJoinCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });

  it("is not obviously deterministic across calls", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateJoinCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});
