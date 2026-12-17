/** Controlled vocabulary for tools (master prompt §9). `slug` is the /tools/category/<slug>/ URL. */
export const TOOL_CATEGORIES = [
  { slug: 'ai-assistants', name: 'AI assistants and chat' },
  { slug: 'ai-coding', name: 'AI coding tools' },
  { slug: 'no-code-builders', name: 'No-code and app builders' },
  { slug: 'website-builders', name: 'Website builders' },
  { slug: 'automation', name: 'Automation and integrations' },
  { slug: 'content-and-writing', name: 'Content and writing' },
  { slug: 'image-and-video', name: 'Image and video' },
  { slug: 'voice-and-audio', name: 'Voice and audio' },
  { slug: 'marketing-and-seo', name: 'Marketing and SEO' },
  { slug: 'sales-and-crm', name: 'Sales and CRM' },
  { slug: 'customer-support', name: 'Customer support' },
  { slug: 'payments-and-commerce', name: 'Payments and commerce' },
  { slug: 'analytics', name: 'Analytics' },
  { slug: 'hosting-and-infrastructure', name: 'Hosting and infrastructure' },
  { slug: 'productivity', name: 'Productivity' },
] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number]['slug'];
export const TOOL_CATEGORY_SLUGS = TOOL_CATEGORIES.map((c) => c.slug) as [ToolCategory, ...ToolCategory[]];
/** A category page is indexable only once it lists this many published tools. */
export const CATEGORY_MIN_TOOLS = 3;
