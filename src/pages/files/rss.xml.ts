import type { APIContext } from 'astro';
import { feed } from '../../lib/feeds';
import { SITE } from '../../lib/site';

export const GET = (context: APIContext) => feed(context, { files: true, posts: false, title: `${SITE.name}: Founder Files`, description: 'Every Founder File: one founder who uses AI to build a business, with every source listed.' });
