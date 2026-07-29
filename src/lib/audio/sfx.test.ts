import { describe, expect, it } from "vitest";
import { readMutedPreference, writeMutedPreference, SFX_NOTES, SFX_STORAGE_KEY } from "./sfx";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
    data,
  };
}

const throwingStorage = {
  getItem: () => {
    throw new Error("storage disabled");
  },
  setItem: () => {
    throw new Error("storage disabled");
  },
};

describe("mute preference", () => {
  it("defaults to unmuted when nothing is stored", () => {
    expect(readMutedPreference(fakeStorage())).toBe(false);
  });

  it("reads a stored muted preference", () => {
    expect(readMutedPreference(fakeStorage({ [SFX_STORAGE_KEY]: "true" }))).toBe(true);
  });

  it("treats any non-'true' stored value as unmuted", () => {
    expect(readMutedPreference(fakeStorage({ [SFX_STORAGE_KEY]: "yes" }))).toBe(false);
  });

  it("round-trips through write then read", () => {
    const storage = fakeStorage();
    writeMutedPreference(storage, true);
    expect(readMutedPreference(storage)).toBe(true);
    writeMutedPreference(storage, false);
    expect(readMutedPreference(storage)).toBe(false);
  });

  it("defaults to audible rather than throwing when storage is unavailable", () => {
    expect(readMutedPreference(throwingStorage)).toBe(false);
    expect(() => writeMutedPreference(throwingStorage, true)).not.toThrow();
  });
});

describe("sfx note tables", () => {
  it("defines at least one note for every cue", () => {
    for (const [name, notes] of Object.entries(SFX_NOTES)) {
      expect(notes.length, `${name} should have notes`).toBeGreaterThan(0);
    }
  });

  it("keeps every note's gain low enough that stacked notes cannot clip", () => {
    for (const [name, notes] of Object.entries(SFX_NOTES)) {
      const total = notes.reduce((sum, n) => sum + n.gain, 0);
      expect(total, `${name} total gain`).toBeLessThan(1);
    }
  });

  it("uses positive frequencies and durations throughout", () => {
    for (const notes of Object.values(SFX_NOTES)) {
      for (const note of notes) {
        expect(note.freq).toBeGreaterThan(0);
        expect(note.duration).toBeGreaterThan(0);
        expect(note.at).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
