# Content guide for AI Founder Files Lead

Content is Markdown in `src/content/<collection>/`. Every change goes through a PR; CI (`ci.yml`) must be green before merging. Publishing decisions are yours, after an independent fact check.

## Create

```sh
node scripts/new-content.mjs file jane-doe-acme     # Founder File, from _template-founder-file.md
node scripts/new-content.mjs blog my-post-slug      # blog post, from _template-blog-post.md
node scripts/new-content.mjs tool lovable           # also: founder, company, idea, comparison
```
The new file starts as `draft: true`, dated today. Templates are `_template-*.md` and are never built.

### Citations, the box and the free steps (Founder Files)

Every figure in a file needs a citation, or the build fails (`npm run check:citations`).

1. Give each source a short `id`: `- { id: starter-story, title: "...", url: "..." }`.
2. Put a marker straight after the figure: `$22,000[^starter-story]`.
3. On the important figures, add a label: `[^id:claim]` (founder's claim), `[^id:reported]` (independently reported) or `[^id:checked]` (checked by us, only for an original record you opened).
4. No source? Use `[^unconfirmed]` and list the figure in `OWNER-TODO.md`. Never guess which source it came from.

Also fill in `atAGlance` (leave out anything unknown) and `copySteps` (3 to 7 free steps, never a paid service). `spokeToFounder` is only for founders we interviewed: see `INTERVIEW-KIT.md`.

The numbers and arrows are built by `src/lib/citations.mjs`. Emails and PDFs leave the markers out.

### Notes to the owner, and posts for letting agents

- Write a question for David as `[DAVID: short question]` in a draft, and repeat it in `OWNER-TODO.md`. The build fails if a published or scheduled entry still has one (`npm run check:notes`).
- `audience: letting-agents` puts a post in the "For letting agents" group on `/blog/` and under "Useful for your team" on `/ai-for-letting-agents/`, links it to the others, and ends it with one button. `authorNote` adds a line to the author box.
- The damp log files are built by `scripts/templates/make-damp-log.py`. They can only be downloaded while their post is live (`src/pages/downloads/[file].ts`).

### Client stories

A story about a business that pays us goes in `src/content/client-stories/`, never in `files/`. Copy the template there. You need the client's written agreement first.

## Founders, companies, tools, ideas and comparisons

These collections are in `src/content/{founders,companies,tools,ideas,comparisons}/`, and each has a `_template-*.md` that explains its fields. Nothing in them is published yet; the pages appear as soon as you publish an entry.

| Type | URL | Must have before publishing (CI enforces) |
|---|---|---|
| Founder | `/founders/<slug>/` | PASS verdict, 2+ sources. To be **indexed**: 150+ word summary and a published Founder File or blog post about them; otherwise the page is noindex and out of the sitemap |
| Company | `/companies/<slug>/` | same as founders. Every revenue figure is labelled, dated and sourced |
| Tool | `/tools/<slug>/`, `/tools/category/<cat>/` | PASS verdict, 2+ sources. Every price has a source and was checked in the last 90 days. Pros and cons say how we know. Affiliate tools set `affiliate.disclosed: true`. Categories come from `src/data/tool-categories.ts`; a category page is indexed at 3+ tools |
| Idea | `/ideas/<slug>/` | PASS verdict, 3+ sources, 1+ evidence, 3+ steps, a unique `searchIntent`, and time to first revenue sourced or "unknown" |
| Comparison | `/compare/<slug>/` | PASS verdict, 4+ sources, 3+ criteria sourced for both tools and checked in the last 90 days, a verdict by use case, a unique `searchIntent` |

The hub pages (`/tools/`, `/ideas/`, `/compare/`) and their footer links appear with the first published entry.

**Seeded drafts.** `node scripts/seed/entities-from-files.mjs` created draft founder and company entries from the live Founder Files (copied, nothing invented). Before publishing one, rewrite the summary as 150+ words of timeless, sourced prose: the copied lines were written for a dated article and say things like "this year".

**Auto-links.** In Founder Files, blog posts and guides, the first mention of a founder, company or tool with an *indexable* page becomes a link: at most 8 per article, never in headings, quotes, existing links or Sources. Nothing to do by hand. A page that drops out of the index loses its links at the next build.

## Guides (`src/content/guides/`)

Articles under a hub, at `/<hub>/<slug>/`. The `hub` field picks the hub, from the list in `src/data/hubs.mjs`. `node scripts/new-content.mjs guide my-guide` makes a draft. To publish, CI needs 600+ words, 3+ sources, a unique `searchIntent`, a link to another page on the site and a PASS verdict. Existing pages that belong to a hub keep their address and are listed as `members` there.

## Solutions (`src/content/solutions/`)

Guides for one workflow or one industry, and our own case studies, at `/solutions/<slug>/`. `node scripts/new-content.mjs solution my-guide` makes a draft. To publish, CI needs: a real `useCase`, 3+ `steps`, 2+ `limits`, 2+ sources, a unique `searchIntent`, 500+ words and a PASS verdict. Nine drafts are briefs waiting for a real example: `evidenceNeeded` says what to find. Never publish one by filling the gaps with general advice.

## Services (`src/data/services.json`)

Prices, copy, FAQ and checkout links for `/services/`, the home page section and the services link at the end of articles all come from this one file. No code change is needed to edit them.

- **Buttons lead to the consultation form**, not to a payment page, because customers pay only after a written scope and accepted terms. `directCheckout: true` would send buttons straight to each `checkoutUrl` again: only the owner decides that. A tier can set its own `directCheckout: true`. None does: the Retainer did until 1 January 2027, when the owner chose to offer it only after a Build.
- **`offer`** says who can buy a tier. Leave it out for a service on sale. `after-build` (the Retainer) keeps its own page but no card. `withdrawn` (the Teardown and the Partnership) hides it everywhere. Never delete a tier: old records and payments look it up. To bring one back, remove `offer`; the Teardown also needs its page from git history and its redirect removed from `vercel.json`.
- **`management`** holds the copy of the Retainer's page, `/services/ai-operations-management/` (the address predates the name).
- **Enquiries:** the chosen tier is the first line of the message in /admin/ and in the notification email.
- **Slugs:** clicks are counted by `slug`, so changing one starts a new count.

## Publishing states (`src/lib/publishing.mjs`)

Set `status` in the frontmatter. Old content without `status` is read from `draft` (`true` = draft, `false` = published).

| status | Page | Sitemap/RSS | Notes |
|---|---|---|---|
| `draft` | no | no | default for new content |
| `scheduled` | from 00:00 **Europe/London** on `publishDate` | from that moment | Before the date a Founder File shows only as a **teaser card** under "Coming up" on the home page (no link, no page). Add `earlyRead: true` to publish the page before its date as an "Early read" (Founder Files only). |
| `published` | yes | yes | A Founder File dated in the future is an early read; a blog post dated in the future waits for its date. |
| `retired` | no | no | needs a permanent redirect in `vercel.json` (CI fails without one) |

Content can only go public with a **PASS fact-check verdict** and enough sources (see the editorial gate in `docs/OPERATIONS.md`).

### Schedule a Founder File

1. Record the fact-check verdict (`factCheck:` in the frontmatter, or `src/data/factcheck.json`).
2. Set `status: scheduled` and `publishDate: 2026-12-27` (the Sunday it goes to subscribers). Remove `draft: true`, or leave it: `status` wins.
3. PR → green → merge. The teaser appears at once. The **Daily Rebuild** (00:10, 06:10 and 12:10 UTC) notices the date has arrived, deploys, waits for the page to go live, then resubmits the sitemap and pings IndexNow.
4. The newsletter send checks that `/files/<slug>/` answers 200 before emailing anyone.

To force a deploy now: `gh workflow run daily-rebuild.yml`. To see what is public: `node scripts/publish/public-set.mjs`, or `curl https://aifounderfiles.com/public-set.json` for what is live.

## Update

1. Change the text.
2. Set `updatedDate: YYYY-MM-DD` and `lastVerified: YYYY-MM-DD` (the day you re-checked every claim against its sources).
3. For a factual correction, add a dated note at the end of the article, e.g. `**Correction, 3 January 2027:** we said X; the source says Y.` (editorial policy: no quiet rewrites).
4. Never change a slug. If you must, retire the old one (below) and redirect.

## Retire

1. Set `status: retired`.
2. Add to `redirects` in `vercel.json`: `{ "source": "/files/old-slug/", "destination": "/files/better-page/", "permanent": true }` (or to `/archive/`).
3. PR. CI fails if the redirect is missing.

## Feeds and discovery

- RSS: `/rss.xml` (everything), `/files/rss.xml`, `/blog/rss.xml`.
- Sitemaps: `/sitemap-index.xml` → `sitemap-files-0.xml`, `sitemap-blog-0.xml`, `sitemap-pages-0.xml` (more types appear as they get pages). Noindex and thin pages are excluded.
- `/llms.txt` lists the key pages and every live file and post for AI search tools.
- IndexNow key: `public/indexnow-key.txt` (public by design).

## Affiliate links

- A programme can be linked once it is in `src/data/affiliates.json`. Its database record (GROK-HANDOVER, section 6) can change the URL or switch the link off without a deploy.
- In content, use `<AffiliateLink slug="tool" placement="inline">text</AffiliateLink>` (MDX) or a Markdown link to `/go/tool/`. Both get `rel="sponsored nofollow"`.
- The page shows the disclosure box at the top automatically, and CI fails if a page has a `/go/` link without it.
- Affiliate relationships never decide coverage, order or verdicts (editorial policy, "Affiliate links").

## Products

`node scripts/new-content.mjs product my-guide` makes a draft from `src/content/products/_template-product.md`. Statuses:
- `draft`: no page.
- `coming-soon`: a page with no buy button.
- `on-sale`: needs a checkout link, a numeric price and a delivery file (CI enforces all three). It also needs the checkout set-up in `docs/OWNER-ACTIONS.md`.
