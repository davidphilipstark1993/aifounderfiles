# Search audit and growth plan

2 January 2027. Nothing on the site has been changed. This is the audit and plan to agree before any work starts. The keyword list is in [`keyword-map.csv`](keyword-map.csv).

## Summary

**The site's technical base is strong. Its problem is that almost nobody finds it yet.** All 62 pages in the sitemap load, and five sampled pages scored 100 out of 100 for speed. In the week to 27 December the site had 113 page views, 4 visits from Google and no sign-ups (weekly report, issue #37).

What should help most, in order:

1. Connect Search Console, so decisions rest on real searches
2. Publish pages that answer practical questions, using facts only our Founder Files and David's own businesses have
3. Turn the calculator into the Opportunity Finder, and link to it from those pages
4. Earn links and mentions from other sites. New pages alone are unlikely to beat Shopify or Zapier

## Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | The brief lists five services. The Teardown (£99) and Partnership (£5,000) were withdrawn on 1 January. Bring them back? | **No.** Keep the Founding Client offer, Audit and Build, with the Retainer after a Build. Point readers to those |
| 2 | Are the five hub addresses below right? | **Yes.** Three are new and two are existing pages made fuller, so no address changes |
| 3 | Are the eight articles below right? | **Yes.** Each has evidence we already hold |
| 4 | Upgrade the calculator where it is, or build the Finder at a new address? | **Upgrade it where it is.** 33 pages already link to it |

## What was found

### Working well

| Area | Result | How it was checked |
|---|---|---|
| Pages | All 62 sitemap pages return 200, name themselves as canonical and can be indexed | Live crawl |
| Redirects | `/teardown/`, `/files/`, `/sitemap.xml`, http and missing-slash addresses all redirect correctly. Unknown pages return 404 | Live |
| Speed | 100 out of 100 on five pages. Main content in 0.9 to 1.1 seconds, no layout shift, 200 to 268 KB | Lighthouse, simulated phone, live site |
| Titles and descriptions | All present, unique and within length. One main heading on every page | Build and `check:seo` |
| Structured data | Article, BreadcrumbList, Organization, WebSite, Person, FAQPage, Service and SoftwareApplication. No ratings or reviews | Build |
| Newsletter | Page, form and health check respond. **No test sign-up was made** | Live and the daily checks |

These are lab speed figures. Google's figures from real visitors weren't available: the free API had reached its daily limit, and a site this small may have none.

### Problems, most important first

| # | Problem | Fix |
|---|---|---|
| 1 | **Search Console isn't connected.** The code is ready, but the `GOOGLE_SERVICE_ACCOUNT_JSON` secret is missing, so every run skips it | David: steps in `docs/OWNER-ACTIONS.md`, item 3. Or export the CSVs |
| 2 | **Hardly any pages answer a general question.** Most are founder profiles, tools and prices. Nothing covers what to automate first, what it costs or what an audit includes | The five hubs and eight articles |
| 3 | **The form was seen 26 times with no sign-ups** in the week to 27 December. That is too few to judge | Keep measuring. Test one change once there are a few hundred views |
| 4 | **Six live articles have no recorded fact-check:** Sam Altman, the Amodeis, Winston Weinberg, Maarten and the two news posts. The site now says every article is checked before publication | David reads them, then the check is recorded |
| 5 | **Useful pages are hard to find.** Ideas is only in the footer, Workflow guides is in neither menu. Few page bodies link to Proof (3), Trades (4) or Letting agents (5) | Put the five hubs in the menu and add links where they help |
| 6 | **Three pages do nearly the same job:** `/founders/`, `/archive/` and `/topics/founder-files/` | Make `/founders/` the main one. Keep all three live and review once there is search data |
| 7 | `/topics/` is a 404, though the topic pages sit under it | Link the topic pages to the new hubs. No redirect needed |
| 8 | The Ideas pages have no "last changed" date in the sitemap | Add them to the date code |
| 9 | Small text on the tan background is too faint (contrast 3.6 and 4.3; the minimum is 4.5). The logo's spoken label doesn't match its text | Darken those colours slightly and fix the label |
| 10 | Two topic pages skip a heading level | Correct the level |
| 11 | `SEARCH-CONSOLE-STEPS.md` and `OWNER-TODO.md` say there is no renovation write-up. It is live at `/proof/renovation-enquiries/` | Correct both |

### Pages that already appear in search

Only one result is on record: `/files/danny-postma-headshotpro/` had 57 impressions, no clicks and an average position of 7.2 from 30 November to 27 December 2026 (pull request #36).

Without Search Console we can't tell which others appear. **So every live page is treated as protected:** no page will be removed, redirected, merged or hidden from search in this plan.

## Keywords

The map has 224 keywords across 72 pages. Each page has one main keyword, and no keyword is given to two pages.

**How far to trust it**

- **Search volume is blank.** No keyword tool or Search Console data was available, and nothing has been guessed.
- **Competition is an estimate** from reading 28 sets of search results on 2 January 2027. The "How we know" column says whether that keyword's own results were read or the estimate comes from a similar search.
- The searches used a US web search tool, not Google itself. Check the Google results again before writing each page.

**What the results showed**

| Type of search | Who appears | What it means for us |
|---|---|---|
| Broad: "AI for small business", "AI business ideas", "make money with AI" | Shopify, Salesforce, Microsoft, Zapier | Very hard. Hubs are worth having to organise the site, but don't expect them to rank soon |
| Cost, audits and quote follow-up | Mostly small agencies and consultants | The best chance, and closest to the services |
| Named founders and their revenue | Indie Hackers, Starter Story, small blogs | A fair chance. Our sourced files are stronger than many of these |
| First customers, what founders earn, whether wrappers pay | Mixed, with weak evidence | Our comparison tables would add something new |

**Overlap to avoid:** `/services/` is for people ready to buy, and `/ai-automation/` is for people learning. Their titles must stay different.

## Site structure

| Hub | Address | Status |
|---|---|---|
| AI for Business | `/ai-for-business/` | New |
| AI Automation | `/ai-automation/` | New |
| AI Business Ideas | `/ideas/` | Existing, made fuller |
| Make Money with AI | `/make-money-with-ai/` | New |
| Founder Files | `/founders/` | Existing, made fuller |

- New guides sit under their hub, such as `/ai-automation/what-to-automate-first/`. Existing pages keep their addresses and link up to a hub.
- A hub goes live only with at least three real pages to link to.
- The companies directory already exists. Single company pages stay unpublished until each has 150 words of sourced text of its own.

## First batch: five hubs and eight articles

| Article | Hub | What makes it original | Leads to |
|---|---|---|---|
| What to automate first | AI Automation | A scoring method, worked through with Maarten's six steps | Opportunity Finder |
| What AI automation costs a small business | AI Automation | Maarten's published bill, and tool prices with dates and links | Build |
| How to automate customer enquiries | AI Automation | David's own renovation firm, including what isn't finished. Uses the draft at `/solutions/customer-enquiry-handling/` | Founding Client |
| What an AI audit includes and costs | AI for Business | A checklist to use without us, and a fair price comparison. Says plainly that we sell one | Audit |
| Claude Code for people who don't code | AI for Business | Maarten's case, including the risks | Newsletter |
| What it costs to start an AI business | AI Business Ideas | What the founders in our files say they spent | Newsletter |
| How AI founders got their first customers | Make Money with AI | A comparison across our files | Newsletter |
| What solo AI founders earn | Make Money with AI | One table, with each figure dated, sourced and labelled as a claim or reported | Newsletter |

**Every article** has one search it answers, inline citations, steps to follow, a link to its hub and one service or newsletter link. It is published only after David has read and checked it.

**Not in this batch:** quote follow-ups, because David's are still in test. The industry pages also wait until there is a real example.

## Opportunity Finder

Keep the calculator's address and its privacy promise that nothing typed leaves the browser. Add:

1. A list of common jobs to choose from
2. For each job, a possible workflow, suitable tools, how hard it is to set up, and where a person must check
3. A low and high time estimate, always labelled as an estimate, with the assumptions shown
4. A next step that matches the result: a guide to do it yourself, the Audit or the Build

No email address is needed to see the result, and no saving is promised.

## Order of work

Each stage is one pull request for David to read and merge. Production is checked after each merge.

| Stage | What | Depends on |
|---|---|---|
| 1 | Fix problems 7 to 11. Add the baseline to the weekly report | Nothing |
| 2 | Opportunity Finder | Stage 1 |
| 3 | AI Automation hub and its three articles | Stage 2 |
| 4 | AI for Business hub and its two articles | Stage 3 |
| 5 | Ideas and Make Money hubs and their three articles | Stage 4 |
| 6 | Fuller Founders page and the new menu | All hubs live |

No database, payment, password or subscriber changes are needed.

## Search Console baseline

**Not available.** To set one, record clicks, impressions, average position and indexed pages for the last 28 days, before stage 3 goes live. Until then the only baseline is the weekly report: 113 page views, 4 visits from Google and 0 sign-ups in the week to 27 December 2026.

## After 30 days

- Look at which new pages are indexed, then impressions, then clicks
- Improve any page with impressions but few clicks before writing more
- Choose the next batch from real queries
- Use the interview replies to strengthen the founder comparisons
