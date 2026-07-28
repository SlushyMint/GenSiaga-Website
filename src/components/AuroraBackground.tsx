// Shared ambient backdrop for every shell surface — replaces each page's
// bespoke glow/line markup. Pure CSS (see AURORA BACKGROUND in globals.css):
// up to 3 large radial-gradient blobs drifting via CSS transform, plus a
// static masked circuit grid. No JS animation loop; the global
// prefers-reduced-motion rule freezes the drift automatically.
export default function AuroraBackground({ variant = "dual" }: { variant?: "green" | "violet" | "dual" }) {
  return (
    <div className={`aurora aurora--${variant}`} aria-hidden="true">
      <div className="aurora__blob aurora__blob--1" />
      <div className="aurora__blob aurora__blob--2" />
      <div className="aurora__blob aurora__blob--3" />
      <div className="aurora__grid" />
    </div>
  );
}
