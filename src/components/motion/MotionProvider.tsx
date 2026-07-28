"use client";

import { LazyMotion, domAnimation } from "framer-motion";

// One provider at the app root. `domAnimation` is framer-motion's small
// feature bundle (animations + variants + hover/tap/focus gestures) — it keeps
// the shipped JS lean vs. importing the full `motion` package. `strict` forbids
// the heavy `motion.*` components, forcing every animated element to use the
// lightweight `m.*` API so the bundle can't silently balloon.
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      {children}
    </LazyMotion>
  );
}
