import { env } from "@/lib/env";

const TIMEOUT_MS = 8000;
const MAX_LENGTH = 700;

export interface DebriefItem {
  label: string;
  explanation: string;
}

/**
 * Rewrites the missed-flags explanations (already-correct, deterministic
 * teaching content straight from scenario data) into one friendlier
 * paragraph. Mirrors enrichExplanation's contract exactly: the LLM never
 * supplies substance — only wording — and this returns null (never throws)
 * on any failure so callers fall back to showing the same explanations as
 * a plain list.
 */
export async function rewriteDebrief(items: DebriefItem[]): Promise<string | null> {
  if (items.length === 0) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(`${env.OLLAMA_BASE_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OLLAMA_MODEL,
        prompt: buildPrompt(items),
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

function buildPrompt(items: DebriefItem[]): string {
  const list = items.map((i, n) => `${n + 1}. [${i.label}] ${i.explanation}`).join("\n");
  return [
    "Kamu membantu menulis ulasan singkat untuk mahasiswa yang baru menyelesaikan simulasi email phishing.",
    "Berikut tanda-tanda bahaya yang TERLEWAT oleh mahasiswa, beserta penjelasan resminya:",
    "",
    list,
    "",
    "Tulis ulang penjelasan di atas menjadi SATU paragraf singkat (maksimal 4 kalimat) dalam Bahasa Indonesia yang ramah dan menyemangati.",
    "ATURAN PENTING: jangan menambahkan fakta, contoh, angka, atau saran baru yang tidak ada di penjelasan asli — hanya ubah gaya bahasanya, bukan substansinya.",
    "Tulis hanya paragraf hasilnya, tanpa pembuka atau tanda kutip.",
  ].join("\n");
}
