import type { APIContext } from 'astro';
import { feed } from '../../lib/feeds';
import { SITE } from '../../lib/site';

export const GET = (context: APIContext) => feed(context, { files: false, posts: true, title: `${SITE.name}: blog`, description: 'Shorter analysis and news from AI Founder Files.' });
