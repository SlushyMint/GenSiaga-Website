// Pure variant/tier resolution — no Supabase, no DOM, so this is trivially
// unit-testable and importable from either a client component or a server
// action. See src/lib/scenarios/load.ts for the client-side fetch wrapper.

export type DifficultyTier = "beginner" | "intermediate" | "advanced";

const TIER_ORDER: DifficultyTier[] = ["beginner", "intermediate", "advanced"];

export function isDifficultyTier(value: string | null | undefined): value is DifficultyTier {
  return value === "beginner" || value === "intermediate" || value === "advanced";
}

export interface ScenarioVariantRow<TContent> {
  id: string;
  slug: string;
  version: number;
  difficulty: DifficultyTier;
  content: TContent;
}

/**
 * Picks one published scenario row for a game out of possibly several
 * interchangeable variants and difficulty tiers. Collapses to the highest
 * `version` per `slug` first (a slug's own content revisions), then walks
 * the tier ladder downward from the requested difficulty toward "beginner"
 * — never escalating to a harder tier than requested — stopping at the
 * first tier that has at least one published variant. This is what makes it
 * safe to ship intermediate/advanced content for only some games: a request
 * for a tier with nothing published quietly degrades to the next-easiest
 * one instead of failing. Picks uniformly at random among same-tier
 * candidates so replaying a game doesn't always show the same scenario.
 */
export function pickVariant<TContent>(
  rows: ScenarioVariantRow<TContent>[],
  preferredDifficulty: DifficultyTier,
  random: () => number = Math.random
): ScenarioVariantRow<TContent> | null {
  if (rows.length === 0) return null;

  const latestBySlug = new Map<string, ScenarioVariantRow<TContent>>();
  for (const row of rows) {
    const existing = latestBySlug.get(row.slug);
    if (!existing || row.version > existing.version) latestBySlug.set(row.slug, row);
  }
  const latest = [...latestBySlug.values()];

  const preferredIdx = TIER_ORDER.indexOf(preferredDifficulty);
  const fallbackChain = TIER_ORDER.slice(0, preferredIdx + 1).reverse();

  for (const tier of fallbackChain) {
    const candidates = latest.filter((row) => row.difficulty === tier);
    if (candidates.length > 0) {
      return candidates[Math.floor(random() * candidates.length)];
    }
  }
  return null;
}
