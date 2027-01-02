# Search audit and growth plan

2 January 2027. Nothing on the site has been changed. This is the audit and plan to agree before any work starts. The keyword list is in [`keyword-map.csv`](keyword-map.csv). Updated the same day with David's Search Console exports.

## Summary

**The site's technical base is strong. Its problem is that few people find it yet, though that has started to change.** In the three months to 30 December, Google showed it 758 times and sent 7 clicks. Showings rose from about 5 a day in November to 38 a day from 19 December, as new pages were indexed.

What should help most, in order:

1. Improve the pages Google already shows for winnable searches: Founders and n8n pricing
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
| 1 | **Hardly any pages answer a general question.** Most are founder profiles, tools and prices. Nothing covers what to automate first, what it costs or what an audit includes, and almost no automation searches show us | The five hubs and eight articles |
| 2 | **Google has chosen not to index 10 pages:** 6 found but not visited, 4 visited but left out. The export doesn't name them | David: open both rows in Search Console's Pages report and send the addresses. Add internal links to them |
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

Google showed 44 addresses in the three months to 30 December. These had the most showings:

| Page | Showings | Clicks | Average position |
|---|---|---|---|
| Winston Weinberg | 125 | 3 | 37.6 |
| Founders | 125 | 1 | 27.3 |
| Sam Altman | 95 | 1 | 48.3 |
| The Amodeis | 81 | 1 | 37.8 |
| Matthew Gallagher | 69 | 1 | 21.5 |
| Maor Shlomo | 66 | 0 | 30.5 |
| Danny Postma | 57 | 0 | 7.2 |
| Pieter Levels | 34 | 0 | 8.7 |
| Tony Dinh | 32 | 0 | 7.6 |

- Founder Files account for 589 of the 868 page showings. The services pages had 4. The trades and letting agent pages had none, but they are very new.
- About half the showings were in the United States (397 of 758). The United Kingdom had 23. Guides should work for readers anywhere, while the services stay aimed at UK firms.
- Danny Postma's search title was changed on 28 December. It is too early to judge.

**Every live page is still treated as protected.** No page will be removed, redirected, merged or hidden from search in this plan.

## Keywords

The map has 235 keywords across 72 pages. Each page has one main keyword, and no keyword is given to two pages.

**How far to trust it**

- **Search volume is blank.** No keyword tool was available, and nothing has been guessed. Where Search Console shows a keyword, our own showings and position are listed.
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

**What the Search Console queries add:** only 266 of the 758 showings come with a query, so this is a partial picture.

- **Most named queries are about famous people:** Sam Altman, the Amodeis and Harvey's founder, mostly at positions 50 to 90. They are hard to win and don't bring our readers. Don't write more for them.
- **"Founders AI", "AI founders" and "AI founders list"** support making `/founders/` a hub.
- **n8n pricing** is the best existing tool topic: several versions of the search appear, at positions from 1 to 43.
- One person searched for the cost of hiring an n8n expert. That fits the cost article, but one search isn't proof of demand.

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
| 1 | Improve what Google already shows: the Founders hub and the n8n pricing page. Fix problems 7 to 11 | Nothing |
| 2 | Opportunity Finder | Stage 1 |
| 3 | AI Automation hub and its three articles | Stage 2 |
| 4 | AI for Business hub and its two articles | Stage 3 |
| 5 | Ideas and Make Money hubs and their three articles | Stage 4 |
| 6 | The new menu | All hubs live |

No database, payment, password or subscriber changes are needed.

## Search Console baseline

From David's exports. Compare the same number of days later.

| | 28 days to 30 December 2026 | Three months to 30 December 2026 |
|---|---|---|
| Showings | 599 | 758 |
| Clicks | 3 | 7 |
| Average position | 27.7 | 29 |

- **Indexed pages:** 48 on 28 December, up from 10 in mid-December. 17 were not indexed: 7 on purpose or as duplicates, and 10 by Google's choice.
- **Three-month data starts on 2 November,** so it covers 59 days.
- Average position can get worse as new pages appear for more searches. Judge it page by page.
- Connecting Search Console directly would update this daily (`docs/OWNER-ACTIONS.md`, item 3). It is useful but no longer blocks the work.

## After 30 days

- Look at which new pages are indexed, then impressions, then clicks
- Improve any page with impressions but few clicks before writing more
- Choose the next batch from real queries
- Use the interview replies to strengthen the founder comparisons
