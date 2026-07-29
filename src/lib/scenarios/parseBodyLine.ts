// Parses a narrative body line that may embed inline decoy markers:
//
//   "Kami mendeteksi [[d:activity]]aktivitas login tidak biasa[[/]] pada akun Anda."
//
// into plain/clickable segments the component can render. Pure and tiny on
// purpose — the alternative (storing HTML in scenario content) would mean
// dangerouslySetInnerHTML on DB-driven text, which is not happening.

export type BodySegment =
  | { kind: "text"; text: string }
  | { kind: "decoy"; decoyId: string; text: string };

const MARKER = /\[\[d:([a-zA-Z0-9_-]+)\]\]([\s\S]*?)\[\[\/\]\]/g;

export function parseBodyLine(line: string): BodySegment[] {
  const segments: BodySegment[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(MARKER)) {
    const [whole, decoyId, inner] = match;
    if (match.index > lastIndex) {
      segments.push({ kind: "text", text: line.slice(lastIndex, match.index) });
    }
    segments.push({ kind: "decoy", decoyId, text: inner });
    lastIndex = match.index + whole.length;
  }

  if (lastIndex < line.length) {
    segments.push({ kind: "text", text: line.slice(lastIndex) });
  }

  // An empty line still renders as one empty text segment rather than
  // nothing, so callers can map 1:1 line -> <p>.
  if (segments.length === 0) segments.push({ kind: "text", text: "" });

  return segments;
}
