"use client";

import { useCallback, useRef } from "react";

type Politeness = "polite" | "assertive";

/**
 * Minimal aria-live announcer. Returns refs for two permanent, empty
 * sr-only regions (one polite, one assertive) that the caller mounts in
 * its own JSX — keeping the markup visible/auditable at each call site
 * instead of hiding it inside the hook.
 *
 * Writes directly via textContent (not React state) so announcing never
 * re-renders the caller's tree, and clears-then-sets with a forced reflow
 * so identical consecutive messages still get re-announced by screen
 * readers (most swallow an update that's byte-identical to what's
 * already there).
 */
export function useAnnouncer() {
  const politeRef = useRef<HTMLDivElement>(null);
  const assertiveRef = useRef<HTMLDivElement>(null);

  const announce = useCallback((message: string, politeness: Politeness = "polite") => {
    const el = politeness === "assertive" ? assertiveRef.current : politeRef.current;
    if (!el) return;
    el.textContent = "";
    void el.offsetHeight;
    el.textContent = message;
  }, []);

  return { politeRef, assertiveRef, announce };
}
