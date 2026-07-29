"use client";

/**
 * Red glow at the screen edges for the final seconds of a game. Purely
 * decorative: `pointer-events: none` (set in .danger-vignette) means it can
 * never intercept a click, and it's hidden from assistive tech — the games
 * already announce time warnings via useAnnouncer, so this would only be
 * duplicate noise.
 */
export default function DangerVignette({ active }: { active: boolean }) {
  if (!active) return null;
  return <div className="danger-vignette" aria-hidden="true" />;
}
