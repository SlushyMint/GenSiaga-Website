// Sound effects are synthesized in-browser (Web Audio oscillators) rather
// than shipped as audio files: no assets to license or download, no bundle
// size cost, and each cue is only a few numbers. Pure data + a tiny player
// so the note tables stay unit-testable.

export type SfxName = "correct" | "wrong" | "tick" | "win" | "lose";

export const SFX_STORAGE_KEY = "gensiaga:sfx-muted";

interface Note {
  /** Hz. */
  freq: number;
  /** Seconds from the start of the cue. */
  at: number;
  /** Seconds. */
  duration: number;
  type: OscillatorType;
  /** Peak gain, 0..1. Kept well below 1 so stacked notes never clip. */
  gain: number;
}

// Rising two-note blip = success; low detuned buzz = mistake; short high
// blip = timer tick; ascending arpeggio = win; descending = lose.
export const SFX_NOTES: Record<SfxName, Note[]> = {
  correct: [
    { freq: 660, at: 0, duration: 0.09, type: "sine", gain: 0.16 },
    { freq: 990, at: 0.08, duration: 0.12, type: "sine", gain: 0.16 },
  ],
  wrong: [
    { freq: 180, at: 0, duration: 0.22, type: "square", gain: 0.1 },
    { freq: 120, at: 0.06, duration: 0.22, type: "square", gain: 0.1 },
  ],
  tick: [{ freq: 880, at: 0, duration: 0.06, type: "triangle", gain: 0.12 }],
  win: [
    { freq: 523, at: 0, duration: 0.12, type: "sine", gain: 0.16 },
    { freq: 659, at: 0.11, duration: 0.12, type: "sine", gain: 0.16 },
    { freq: 784, at: 0.22, duration: 0.12, type: "sine", gain: 0.16 },
    { freq: 1047, at: 0.33, duration: 0.24, type: "sine", gain: 0.18 },
  ],
  lose: [
    { freq: 440, at: 0, duration: 0.16, type: "triangle", gain: 0.14 },
    { freq: 349, at: 0.15, duration: 0.16, type: "triangle", gain: 0.14 },
    { freq: 262, at: 0.3, duration: 0.34, type: "triangle", gain: 0.14 },
  ],
};

export function readMutedPreference(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(SFX_STORAGE_KEY) === "true";
  } catch {
    // Private-browsing / disabled storage — default to audible rather than
    // failing the whole game.
    return false;
  }
}

export function writeMutedPreference(storage: Pick<Storage, "setItem">, muted: boolean): void {
  try {
    storage.setItem(SFX_STORAGE_KEY, String(muted));
  } catch {
    // Preference just won't persist; playback still works this session.
  }
}

let sharedContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  // One context for the whole app — browsers cap how many can exist, and
  // creating one per sound leaks them.
  sharedContext ??= new Ctor();
  return sharedContext;
}

/**
 * Plays a cue. Never throws: audio is decoration, so a browser that blocks
 * or doesn't support it must not break gameplay.
 */
export function playSfx(name: SfxName): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    // Browsers start the context suspended until a user gesture; every game
    // is entered by clicking, so this resolves on the first real interaction.
    if (ctx.state === "suspended") void ctx.resume();

    const start = ctx.currentTime;
    for (const note of SFX_NOTES[name]) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = note.type;
      osc.frequency.value = note.freq;

      // Tiny attack + exponential decay: a raw on/off gate would click
      // audibly at these durations.
      const noteStart = start + note.at;
      const noteEnd = noteStart + note.duration;
      amp.gain.setValueAtTime(0.0001, noteStart);
      amp.gain.exponentialRampToValueAtTime(note.gain, noteStart + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      osc.connect(amp).connect(ctx.destination);
      osc.start(noteStart);
      osc.stop(noteEnd + 0.02);
    }
  } catch {
    // Ignore — see doc comment.
  }
}
