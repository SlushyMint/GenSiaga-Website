import { env } from "@/lib/env";
import type { RecommendationResult } from "./rules";

const TIMEOUT_MS = 8000;
const MAX_LENGTH = 400;

/**
 * Rewrites the already-correct deterministic explanation into more natural,
 * encouraging prose via a local Ollama model — never synthesizes a new
 * recommendation from raw evidence. The rule engine's decision (competency
 * gap, recommended scenario/difficulty/confidence) is untouched by this;
 * only the wording of `explanation` may change, and only if this succeeds.
 *
 * Returns null (never throws) on any failure — network error, timeout,
 * non-200, or an unusable response — so callers can fall back to the
 * deterministic explanation with no special-casing.
 */
export async function enrichExplanation(recommendation: RecommendationResult): Promise<string | null> {
  const prompt = buildPrompt(recommendation);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(`${env.OLLAMA_BASE_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OLLAMA_MODEL,
        prompt,
        stream: false,
        options: { temperature: 0.4 },
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;

    const data = await response.json();
    const text = typeof data.response === "string" ? data.response.trim() : "";

    if (text.length === 0 || text.length > MAX_LENGTH) return null;

    return text;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildPrompt(recommendation: RecommendationResult): string {
  return [
    "Kamu membantu menulis ulang pesan rekomendasi belajar untuk mahasiswa yang sedang belajar keamanan siber.",
    "Tulis ulang kalimat berikut menjadi 1-2 kalimat yang lebih natural dan menyemangati, dalam Bahasa Indonesia.",
    "ATURAN PENTING: jangan menambahkan angka, fakta, atau rekomendasi baru yang tidak ada di kalimat asli — hanya ubah gaya bahasanya, bukan substansinya.",
    "",
    `Kalimat asli: "${recommendation.explanation}"`,
    `Kategori kompetensi: ${recommendation.competencyGap}`,
    `Data pendukung: ${JSON.stringify(recommendation.evidence)}`,
    "",
    "Tulis hanya kalimat hasil tulis ulang, tanpa penjelasan tambahan atau tanda kutip.",
  ].join("\n");
}
