// Ambiguity-excluded charset (no 0/O, 1/I/L) so a code is easy to read
// aloud or copy off a projector without misreading.
const CHARSET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** Generates a random, human-typeable cohort join code. Not guaranteed
 * unique by itself — callers insert with a unique constraint and retry on
 * conflict. */
export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return code;
}
