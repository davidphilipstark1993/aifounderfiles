import { getCollection, type CollectionEntry } from 'astro:content';
import { getPublishedFiles, showDrafts, type FileEntry } from './files';
import { isLive } from './publishing.mjs';

export type BlogEntry = CollectionEntry<'blog'>;

/**
 * Published blog posts, newest first.
 * Drafts appear in `npm run dev` only (unless PUBLIC_SHOW_DRAFTS=false).
 * Future-dated posts are also withheld from production builds until their publishDate.
 */
export async function getPublishedPosts(): Promise<BlogEntry[]> {
  const all = await getCollection('blog', ({ data }) => showDrafts || isLive('blog', data));
  return all.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime());
}

export const blogUrl = (entry: BlogEntry) => `/blog/${entry.id}/`;

/** Posts for one trade, newest first. Live posts only, except in `npm run dev`. */
export const postsFor = async (audience: BlogEntry['data']['audience']) => (audience ? (await getPublishedPosts()).filter((p) => p.data.audience === audience) : []);

/** The single button at the end of a trade's posts. */
export const AUDIENCE_PANELS = {
  'letting-agents': {
    label: 'For letting agents · Paid service',
    heading: 'Rather someone else handled the repair inbox?',
    text: 'We can set up one admin job, such as sorting repair reports, and run it for you. See what it covers and what it costs.',
    button: 'See AI for letting agents',
    href: '/ai-for-letting-agents/',
  },
} as const;

/** Resolve optional relatedFiles slugs to published founder files, in the order given. */
export async function resolveRelatedFiles(slugs: string[] | undefined): Promise<FileEntry[]> {
  if (!slugs?.length) return [];
  const files = await getPublishedFiles();
  const byId = new Map(files.map((f) => [f.id, f]));
  return slugs.flatMap((slug) => {
    const entry = byId.get(slug);
    return entry ? [entry] : [];
  });
}
