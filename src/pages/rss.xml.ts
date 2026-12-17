import type { APIContext } from 'astro';
import { feed } from '../lib/feeds';

/** Combined feed: Founder Files and blog posts. */
export const GET = (context: APIContext) => feed(context, { files: true, posts: true });
