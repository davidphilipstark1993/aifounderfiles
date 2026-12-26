// Reads service tiers at runtime (src/data is bundled with the functions via vercel.json includeFiles).
import fs from 'node:fs';
import path from 'node:path';

export interface CatalogService {
  slug: string;
  name: string;
  price?: number;
  billing?: 'monthly' | 'one_off';
}

let cached: CatalogService[] | undefined;
function load(): CatalogService[] {
  try {
    return (JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/services.json'), 'utf8')) as { tiers: CatalogService[] }).tiers;
  } catch {
    return [];
  }
}

/** The tier with this slug, or null for anything we don't sell. */
export function serviceBySlug(slug: unknown): CatalogService | null {
  if (typeof slug !== 'string' || !slug) return null;
  cached ??= load();
  return cached.find((t) => t.slug === slug) ?? null;
}
