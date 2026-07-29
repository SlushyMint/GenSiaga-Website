"use client";

import { useCallback, useSyncExternalStore } from "react";
import { playSfx, readMutedPreference, writeMutedPreference, type SfxName } from "./sfx";

// Module-level store rather than per-component state: the mute preference is
// app-wide, so every MuteToggle stays in sync, and useSyncExternalStore reads
// localStorage without a setState-in-effect (which also keeps SSR happy —
// the server snapshot is always "unmuted" and React reconciles after hydration).
let mutedState: boolean | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): boolean {
  mutedState ??= readMutedPreference(window.localStorage);
  return mutedState;
}

function getServerSnapshot(): boolean {
  return false;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setMutedState(next: boolean): void {
  mutedState = next;
  writeMutedPreference(window.localStorage, next);
  for (const listener of listeners) listener();
}

/**
 * Game sound effects + a persisted, app-wide mute preference. `play` keeps a
 * stable identity because the games call it from setInterval/setTimeout
 * closures that are deliberately not re-created each render; it reads the
 * live mute state at call time, so a mid-round toggle is still respected.
 */
export function useSfx() {
  const muted = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const play = useCallback((name: SfxName) => {
    if (mutedState) return;
    playSfx(name);
  }, []);

  const toggleMuted = useCallback(() => {
    setMutedState(!mutedState);
  }, []);

  return { play, muted, toggleMuted };
}
