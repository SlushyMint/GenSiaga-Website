// Minimal ambient types for canvas-confetti (no @types package installed).
declare module "canvas-confetti" {
  interface ConfettiOptions {
    particleCount?: number;
    angle?: number;
    spread?: number;
    startVelocity?: number;
    decay?: number;
    gravity?: number;
    drift?: number;
    ticks?: number;
    origin?: { x?: number; y?: number };
    colors?: string[];
    shapes?: string[];
    scalar?: number;
    zIndex?: number;
    disableForReducedMotion?: boolean;
  }
  interface ConfettiFn {
    (options?: ConfettiOptions): Promise<null> | null;
    reset: () => void;
  }
  const confetti: ConfettiFn;
  export default confetti;
}
