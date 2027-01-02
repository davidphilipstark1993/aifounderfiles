import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { isLive } from './publishing.mjs';
import { entityIndex, norm } from './entity-index.mjs';
import { showDrafts, getPublishedFiles, type FileEntry } from './files';
import { getPublishedPosts, type BlogEntry } from './blog';
import { TOOL_CATEGORIES, CATEGORY_MIN_TOOLS } from '../data/tool-categories';

export type FounderEntry = CollectionEntry<'founders'>;
export type CompanyEntry = CollectionEntry<'companies'>;
export type ToolEntry = CollectionEntry<'tools'>;
export type IdeaEntry = CollectionEntry<'ideas'>;
export type ComparisonEntry = CollectionEntry<'comparisons'>;
export type SolutionEntry = CollectionEntry<'solutions'>;
export type ProductEntry = CollectionEntry<'products'>;
export type GuideEntry = CollectionEntry<'guides'>;
type EntityCollection = 'founders' | 'companies' | 'tools' | 'ideas' | 'comparisons' | 'products' | 'solutions' | 'guides';

const byName = (a: { data: { name?: string; title?: string } }, b: { data: { name?: string; title?: string } }) =>
  String(a.data.name ?? a.data.title).localeCompare(String(b.data.name ?? b.data.title), 'en-GB');

/** Live entries of an entity collection (draft preview builds show everything). */
export async function getLive<C extends EntityCollection>(collection: C): Promise<CollectionEntry<C>[]> {
  const all = (await getCollection(collection, ({ data }) => showDrafts || isLive(collection, data))) as CollectionEntry<C>[];
  return all.sort(byName);
}

export const URL_PREFIX: Record<EntityCollection, string> = { founders: '/founders/', companies: '/companies/', tools: '/tools/', ideas: '/ideas/', comparisons: '/compare/', products: '/products/', solutions: '/solutions/', guides: '/' };
export const entityUrl = (e: { collection: EntityCollection; id: string }) => `${URL_PREFIX[e.collection]}${e.id}/`;

/** A guide's address starts with its hub. */
export const guideUrl = (e: GuideEntry) => `/${e.data.hub}/${e.id}/`;

/** Anti-thin rule (src/lib/entity-index.mjs): the page is noindex and out of the sitemap until it passes. */
export function isIndexable(e: { collection: EntityCollection; id: string }): boolean {
  return entityIndex().byUrl.get(entityUrl(e))?.indexable ?? false;
}

/** Published Founder Files and blog posts that cover a founder or company. */
export async function relatedContent(e: { collection: EntityCollection; id: string }): Promise<{ files: FileEntry[]; posts: BlogEntry[] }> {
  const rel = entityIndex().byUrl.get(entityUrl(e))?.related ?? { files: [], posts: [] };
  const files = (await getPublishedFiles()).filter((f) => rel.files.includes(f.id));
  const posts = (await getPublishedPosts()).filter((p) => rel.posts.includes(p.id));
  return { files, posts };
}

/** Resolve references, dropping any that point at unpublished entries. */
export async function liveRefs<C extends EntityCollection>(refs: { collection: C; id: string }[] = []): Promise<CollectionEntry<C>[]> {
  const out: CollectionEntry<C>[] = [];
  for (const r of refs) {
    const e = (await getEntry(r.collection, r.id)) as CollectionEntry<C> | undefined;
    if (e && (showDrafts || isLive(r.collection, e.data))) out.push(e);
  }
  return out;
}

/** Tool categories with enough published tools to have their own indexable page. */
export async function liveCategories(tools?: ToolEntry[]) {
  const list = tools ?? (await getLive('tools'));
  return TOOL_CATEGORIES.map((c) => ({ ...c, tools: list.filter((t) => (t.data.category as string[]).includes(c.slug)) })).filter((c) => c.tools.length > 0).map((c) => ({ ...c, indexable: c.tools.length >= CATEGORY_MIN_TOOLS }));
}

/** The entity page for a Founder File's founder or company, if one is live and indexable. */
export async function entityPagesForFile(file: FileEntry): Promise<{ name: string; url: string; kind: 'founder' | 'company' }[]> {
  const idx = entityIndex();
  return idx.entities
    .filter((e) => (e.collection === 'founders' || e.collection === 'companies') && e.indexable && e.related.files.includes(file.id))
    .map((e) => ({ name: e.names[0], url: e.url, kind: e.collection === 'founders' ? ('founder' as const) : ('company' as const) }));
}

/** The first live solution guide that uses one of these tools, for the services panel on tool, comparison and idea pages. */
export async function relatedSolution(toolIds: string[]): Promise<{ href: string; text: string } | undefined> {
  const hit = (await getLive('solutions')).find((s) => s.data.tools.some((t) => toolIds.includes(t.id)));
  return hit && { href: entityUrl(hit), text: `Guide: ${hit.data.title}` };
}

export const formatMoney = (price: number, currency: string) =>
  price === 0 ? 'Free' : new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: price % 1 ? 2 : 0 }).format(price);

/** The indexable entity page for a founder or company name, if one exists (so hubs can link to it). */
export function profileUrlFor(collection: 'founders' | 'companies', name: string): string | undefined {
  const n = norm(name);
  return entityIndex().entities.find((e) => e.collection === collection && e.indexable && e.names.some((x) => norm(x) === n))?.url;
}
