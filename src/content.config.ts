import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { reference } from 'astro:content';
import { TOOL_CATEGORY_SLUGS } from './data/tool-categories';
import { GUIDE_HUBS } from './data/hubs.mjs';

// Editorial-policy fields shared by every collection (master prompt §19). All optional, so existing content still builds;
// scripts/checks/editorial.mjs decides what public content must have.
const source = z.object({
  // Short id for numbered citations, e.g. [^starter-story] in the text (src/lib/citations.mjs).
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/).optional(),
  title: z.string(),
  url: z.url(),
  accessed: z.coerce.date().optional(),
  type: z.enum(['primary', 'news', 'company', 'other']).optional(),
});
const factCheck = z.object({
  verdict: z.enum(['PASS', 'FAIL']),
  checkedBy: z.string(),
  checkedDate: z.coerce.date(),
});
const sponsored = z.object({ sponsor: z.string(), disclosure: z.string() });
const editorial = {
  // Publishing state (src/lib/publishing.mjs). Absent → derived from `draft`. Retiring needs a 301 in vercel.json.
  status: z.enum(['draft', 'scheduled', 'published', 'retired']).optional(),
  factCheck: factCheck.optional(),
  // Last date every claim was re-checked against its sources. Until set, freshness uses updatedDate ?? publishDate.
  lastVerified: z.coerce.date().optional(),
  sponsored: sponsored.optional(),
};

const files = defineCollection({
  loader: glob({ pattern: ['**/*.{md,mdx}', '!**/_*'], base: './src/content/files' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // The H1 on the website: the founder's name and "AI", e.g. "How Maarten used AI to rebuild his business".
      // `title` stays the issue title used in the PDF, email, cards and share image. Falls back to title.
      headline: z.string().optional(),
      standfirst: z.string(),
      // Search-result overrides: a title of about 60 characters and a description of about 160. Both fall back to title/standfirst.
      seoTitle: z.string().optional(),
      metaDescription: z.string().optional(),
      // One line on how the founder uses AI, shown on /founders/. Only what the file itself says.
      aiUseCase: z.string().optional(),
      // 'behind-the-tools' marks profiles of the people who make the AI tools founders use (OpenAI, Anthropic).
      // They are listed separately on /founders/ and the home page.
      coverage: z.enum(['built-with-ai', 'behind-the-tools']).default('built-with-ai'),
      fileNumber: z.number().int().positive(),
      publishDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      author: z.string(),
      founder: z.object({
        name: z.string(),
        role: z.string(),
        linkedin: z.url().optional(),
        // When a file covers more than one founder, list each person for structured data (Person markup).
        people: z.array(z.object({ name: z.string(), jobTitle: z.string() })).optional(),
      }),
      company: z.object({
        name: z.string(),
        website: z.url().optional(),
        // Any of these can be omitted (shown as "Undisclosed") or written as "Undisclosed".
        founded: z.coerce.string().optional(),
        hq: z.string().optional(),
        sector: z.string(),
        stage: z.string().optional(),
        funding: z.string().optional(),
        businessModel: z.string().optional(),
      }),
      pillar: z.enum(['founder-files', 'company-files', 'how-they-built-it', 'business-models']).default('founder-files'),
      tags: z.array(z.string()),
      heroImage: z.object({ src: image(), alt: z.string() }).optional(),
      sources: z.array(source),
      draft: z.boolean().default(false),
      // With status 'scheduled': publish the page before publishDate as an "early read".
      earlyRead: z.boolean().optional(),
      // Tools the file talks about, listed under "Tools in this file". Only live tools are shown.
      toolsMentioned: z.array(reference('tools')).default([]),
      // "At a glance" box near the top. Leave out anything the sources don't say. Citation markers work here.
      atAGlance: z
        .object({ built: z.string(), cost: z.string().optional(), tools: z.string().optional(), firstCustomer: z.string().optional(), copy: z.string() })
        .strict()
        .optional(),
      // "What you can copy": free steps a reader can do alone. Never mention our services here. **Bold** and citation markers work.
      // Set ONLY when we interviewed the founder ourselves and hold their written consent (INTERVIEW-KIT.md). Shows a label.
      spokeToFounder: z.object({ date: z.coerce.date(), how: z.string() }).strict().optional(),
      copySteps: z.array(z.string()).min(3).max(7).optional(),
      ...editorial,
    }),
});

const blog = defineCollection({
  loader: glob({ pattern: ['**/*.{md,mdx}', '!**/_*'], base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    // Search-result title override of about 60 characters. Falls back to title.
    seoTitle: z.string().optional(),
    // Meta description override of about 160 characters. Falls back to description (the standfirst).
    seoDescription: z.string().optional(),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string(),
    tags: z.array(z.string()).default([]),
    sources: z.array(source).default([]),
    relatedFiles: z.array(z.string()).optional(),
    // Posts for one trade. They get their own group on /blog/, link to each other, and end with one button to that trade's page.
    audience: z.enum(['letting-agents']).optional(),
    // One extra line in the author box, for posts where the author's day job matters. Only what the owner has confirmed.
    authorNote: z.string().optional(),
    draft: z.boolean().default(false),
    ...editorial,
  }),
});

// ---------- Entity and directory collections (master prompt §7–§10) ----------
// Client stories are about businesses that pay us. They are NOT editorial: separate collection, address, label and
// colours, and .strict() stops anyone giving one a file number or founder fields. See /editorial-policy/#client-stories.
const clientStories = defineCollection({
  loader: glob({ pattern: ['**/*.{md,mdx}', '!**/_*'], base: './src/content/client-stories' }),
  schema: z
    .object({
      title: z.string(),
      description: z.string(),
      client: z.string(),
      service: z.string(),
      /** The date the client agreed in writing to this text being published. */
      consentDate: z.coerce.date(),
      publishDate: z.coerce.date(),
      draft: z.boolean().default(true),
    })
    .strict(),
});

const loaderFor = (dir: string) => glob({ pattern: ['**/*.{md,mdx}', '!**/_*'], base: `./src/content/${dir}` });
const EVIDENCE = z.enum(['Confirmed', 'Company-reported', 'Independently reported', 'Estimate', 'Our view']);
const pubStatus = z.enum(['draft', 'scheduled', 'published', 'retired']).default('draft');
const common = {
  status: pubStatus,
  publishDate: z.coerce.date().optional(),
  updatedDate: z.coerce.date().optional(),
  lastVerified: z.coerce.date(),
  sources: z.array(source),
  factCheck: factCheck.optional(),
  sponsored: sponsored.optional(),
};

const founders = defineCollection({
  loader: loaderFor('founders'),
  schema: z.object({
    name: z.string(),
    aliases: z.array(z.string()).default([]),
    roles: z.array(z.string()).min(1),
    companies: z.array(reference('companies')).default([]),
    birthYear: z.number().int().min(1900).max(2020).optional(),
    location: z.string().optional(),
    links: z.object({ site: z.url().optional(), x: z.url().optional(), linkedin: z.url().optional() }).default({}),
    // Plain prose, at least 150 words before the page is indexed (scripts/checks/editorial.mjs, src/lib/entity-rules.mjs).
    summary: z.string(),
    aiUseCase: z.string().optional(),
    coverage: z.enum(['built-with-ai', 'behind-the-tools']).default('built-with-ai'),
    builtWithoutCode: z.boolean().optional(),
    team: z.enum(['solo', 'team']).optional(),
    tags: z.array(z.string()).default([]),
    ...common,
  }),
});

const companies = defineCollection({
  loader: loaderFor('companies'),
  schema: z.object({
    name: z.string(),
    aliases: z.array(z.string()).default([]),
    website: z.url().optional(),
    founded: z.coerce.string().optional(),
    hq: z.string().optional(),
    sector: z.string(),
    businessModel: z.string().optional(),
    stage: z.string().optional(),
    funding: z.object({ amount: z.string(), date: z.coerce.date().optional(), source: z.url().optional() }).optional(),
    // Every figure is labelled with the editorial policy's evidence labels and sourced.
    revenueClaims: z.array(z.object({ value: z.string(), label: EVIDENCE, date: z.coerce.date(), source: z.url() })).default([]),
    founders: z.array(reference('founders')).default([]),
    tools: z.array(reference('tools')).default([]),
    builtWithoutCode: z.boolean().optional(),
    team: z.enum(['solo', 'team']).optional(),
    summary: z.string(),
    ...common,
  }),
});

const basis = z.enum(['tested', 'documented', 'reported']);
const tools = defineCollection({
  loader: loaderFor('tools'),
  schema: z.object({
    name: z.string(),
    aliases: z.array(z.string()).default([]),
    vendor: z.string(),
    website: z.url(),
    category: z.array(z.enum(TOOL_CATEGORY_SLUGS)).min(1),
    useCases: z.array(z.string()).default([]),
    noCode: z.boolean(),
    summary: z.string(),
    // Search title, when the default ("<name>: prices, pros and cons for founders") isn't what people search for.
    seoTitle: z.string().max(60).optional(),
    pricing: z
      .array(z.object({ plan: z.string(), price: z.number().nonnegative(), currency: z.string().regex(/^[A-Z]{3}$/), period: z.enum(['month', 'year', 'one-off', 'usage']), sourceUrl: z.url(), verifiedDate: z.coerce.date() }))
      .default([]),
    freePlan: z.boolean().optional(),
    freeTrial: z.boolean().optional(),
    pros: z.array(z.object({ text: z.string(), basis, source: z.url() })).default([]),
    cons: z.array(z.object({ text: z.string(), basis, source: z.url() })).default([]),
    affiliate: z.object({ slug: z.string(), programme: z.string(), disclosed: z.literal(true) }).optional(),
    alternatives: z.array(reference('tools')).default([]),
    usedBy: z.array(z.object({ founder: reference('founders').optional(), company: reference('companies').optional(), file: z.string(), note: z.string().optional() })).default([]),
    // Shown as "Questions" on the tool page, with FAQPage JSON-LD.
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    ...common,
  }),
});

const ideas = defineCollection({
  loader: loaderFor('ideas'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    // One line, unique across the site: the search this page answers.
    searchIntent: z.string(),
    startupCost: z.object({ band: z.enum(['£0', '<£100', '<£1k', '£1k+']), notes: z.string().optional() }),
    skillLevel: z.enum(['beginner', 'intermediate', 'advanced']),
    codingRequired: z.boolean(),
    // Give a source in `sources`, or write "unknown".
    timeToFirstRevenue: z.string(),
    monetisation: z.array(z.enum(['affiliate', 'digital-product', 'service', 'saas', 'ads', 'sponsorship'])).min(1),
    tools: z.array(reference('tools')).default([]),
    evidence: z.array(z.object({ type: z.enum(['founder-file', 'source']), ref: z.string().optional(), url: z.url().optional(), /* one of the editorial policy's evidence labels */ label: z.string(), /* visible link text; falls back to the label */ text: z.string().optional() })).default([]),
    risks: z.array(z.string()).default([]),
    steps: z.array(z.object({ name: z.string(), text: z.string() })).default([]),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    ...common,
  }),
});

const comparisons = defineCollection({
  loader: loaderFor('comparisons'),
  schema: z.object({
    toolA: reference('tools'),
    toolB: reference('tools'),
    searchIntent: z.string(),
    title: z.string(),
    description: z.string(),
    criteria: z.array(z.object({ name: z.string(), a: z.string(), b: z.string(), sourceA: z.url(), sourceB: z.url(), verifiedDate: z.coerce.date() })).default([]),
    verdicts: z.array(z.object({ useCase: z.string(), pick: z.enum(['a', 'b', 'depends']), reasoning: z.string() })).default([]),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    ...common,
  }),
});

// Our own digital products (§14). Nothing is on sale until the owner opens a checkout account.
const products = defineCollection({
  loader: loaderFor('products'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    deliverables: z.array(z.string()).min(1),
    format: z.string(),
    priceDisplay: z.string(),
    // For Product JSON-LD offers: only when on sale, and only the real price.
    price: z.number().nonnegative().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).optional(),
    checkoutProvider: z.enum(['stripe-payment-link', 'lemonsqueezy', 'gumroad', 'none']).default('none'),
    checkoutUrl: z.url().optional(),
    // Path of the file in the PRIVATE "products" storage bucket, emailed as an expiring link after payment.
    deliveryFile: z.string().optional(),
    status: z.enum(['draft', 'coming-soon', 'on-sale']).default('draft'),
    refundPolicy: z.string(),
    sources: z.array(source).default([]),
    lastVerified: z.coerce.date().optional(),
  }),
});

// Guides for one industry or one workflow, and case studies the publisher owns (docs/CONTENT.md, "Solutions").
// CI refuses to publish one without a real use case, 3+ steps, 2+ limits, 2+ sources and its own search intent.
const solutions = defineCollection({
  loader: loaderFor('solutions'),
  schema: z.object({
    kind: z.enum(['industry', 'workflow', 'case-study']),
    title: z.string(),
    seoTitle: z.string().optional(),
    description: z.string(),
    searchIntent: z.string(),
    audience: z.string(),
    // The real example the page rests on: whose it is and how we know.
    useCase: z.object({ text: z.string(), label: EVIDENCE }).optional(),
    steps: z.array(z.object({ name: z.string(), text: z.string(), check: z.string().optional() })).default([]),
    limits: z.array(z.string()).default([]),
    tools: z.array(reference('tools')).default([]),
    // For the writer: what must be found before this can be published. Never shown.
    evidenceNeeded: z.array(z.string()).default([]),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    ...common,
  }),
});

// Articles under a hub: src/content/guides/<slug>.md with `hub: ai-automation` becomes /ai-automation/<slug>/.
// Hubs are listed in src/data/hubs.mjs; each has its own page in src/pages/.
const guides = defineCollection({
  loader: loaderFor('guides'),
  schema: z.object({
    hub: z.enum(GUIDE_HUBS as [string, ...string[]]),
    title: z.string(),
    seoTitle: z.string().max(60).optional(),
    description: z.string().max(155),
    // The one search this page answers, unique across the site.
    searchIntent: z.string(),
    lede: z.string(),
    // Two or three sentences that answer the search, shown in a box at the top.
    answer: z.string(),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    /** The one thing to do next, as a button. */
    next: z.object({ href: z.string(), text: z.string(), intro: z.string() }),
    related: z.array(z.object({ href: z.string(), text: z.string() })).min(2),
    ...common,
  }),
});

export const collections = { clientStories, files, blog, founders, companies, tools, ideas, comparisons, products, solutions, guides };
