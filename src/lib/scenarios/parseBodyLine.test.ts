import { describe, expect, it } from "vitest";
import { parseBodyLine } from "./parseBodyLine";

describe("parseBodyLine", () => {
  it("returns a single text segment for a plain line", () => {
    expect(parseBodyLine("Halo dunia.")).toEqual([{ kind: "text", text: "Halo dunia." }]);
  });

  it("extracts a decoy marker with surrounding text", () => {
    expect(parseBodyLine("Kami mendeteksi [[d:activity]]aktivitas tidak biasa[[/]] pada akun Anda.")).toEqual([
      { kind: "text", text: "Kami mendeteksi " },
      { kind: "decoy", decoyId: "activity", text: "aktivitas tidak biasa" },
      { kind: "text", text: " pada akun Anda." },
    ]);
  });

  it("handles a line that is entirely one decoy", () => {
    expect(parseBodyLine("[[d:x]]semua teks[[/]]")).toEqual([{ kind: "decoy", decoyId: "x", text: "semua teks" }]);
  });

  it("handles multiple decoys in one line", () => {
    expect(parseBodyLine("[[d:a]]satu[[/]] dan [[d:b]]dua[[/]]")).toEqual([
      { kind: "decoy", decoyId: "a", text: "satu" },
      { kind: "text", text: " dan " },
      { kind: "decoy", decoyId: "b", text: "dua" },
    ]);
  });

  it("returns one empty text segment for an empty line (keeps line->p mapping 1:1)", () => {
    expect(parseBodyLine("")).toEqual([{ kind: "text", text: "" }]);
  });

  it("leaves an unterminated marker as plain text rather than swallowing it", () => {
    expect(parseBodyLine("teks [[d:x]]tanpa penutup")).toEqual([{ kind: "text", text: "teks [[d:x]]tanpa penutup" }]);
  });
});
