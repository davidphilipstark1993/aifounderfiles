// The content hubs that hold guides. Each has its own page in src/pages/, and a hub goes live only once three real pages can sit under it.
/** @type {{slug: string, name: string, linkText: string, members: string[]}[]} `members`: existing pages that link up to the hub and keep their address. */
export const HUBS = [
  { slug: 'ai-for-business', name: 'AI for business', linkText: 'AI for small businesses', members: ['/blog/how-founders-use-claude/', '/blog/how-founders-use-chatgpt/'] },
  {
    slug: 'ai-automation',
    name: 'AI automation',
    linkText: 'AI automation for small businesses',
    members: ['/solutions/', '/compare/make-vs-n8n/', '/tools/make/', '/tools/n8n/', '/blog/best-no-code-ai-automation-tools-solopreneurs-2026/'],
  },
  { slug: 'ideas', name: 'AI business ideas', linkText: 'AI business ideas', members: [] },
  { slug: 'make-money-with-ai', name: 'Make money with AI', linkText: 'making money with AI', members: ['/blog/solo-ai-founder-stack-pricing-2026/'] },
];
export const GUIDE_HUBS = HUBS.map((h) => h.slug);
/** The hub an existing page belongs to. A member ending in a section, such as /solutions/, covers every page under it. */
export const hubFor = (/** @type {string} */ path) => HUBS.find((h) => h.members.some((m) => path.startsWith(m)));
