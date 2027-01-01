# Audit: from 6/10 to 8/10

Phase 0, 1 January 2027. Branch `site-to-8`, cut from `main` at `bb0f43f`. Nothing on the site has changed yet.

"Live" means published today. Files 12 to 14 are scheduled and only show a teaser.

## The short version

1. **The editorial policy makes a promise the files break.** It says "Before publication we check facts about the company and founder with them". Ten files say we didn't speak to the founder, and none says we did. This wasn't in the brief and is the most serious problem on the site.
2. **Nobody is named**, as you said. The fact-checkers are unnamed too.
3. **No figure links to its source.** All 14 files have a source list, and none has a link from the text to it.
4. **Hull Trades contradicts our Proof page.** We say 212 listings. Hull Trades' own site says 188, counted live, and 0 paying members on 30 December.
5. **Most of the figure mismatches are small**, but one is a plain error: the Amodei file puts ChatGPT's launch "about a year" before March 2023. It was 30 November 2022.
6. **The services links outnumber the newsletter prompts** inside each article, three to one. One of them is inside the "Copy this" box.

## 1. Earlier work

- Earlier audits: `docs/AUDIT-2026-12.md`, `docs/HANDOVER-2026-12.md`, `docs/OWNER-ACTIONS.md` and `docs/strategy.md`. The last one already flagged the false policy line.
- No earlier `AUDIT-TO-8.md`, `OWNER-TODO.md` or `site-to-8` branch existed.
- PR #34 is open and adds the "Our other sites" footer, which is already on `main`. Task 19 removes it, so that PR can be closed.
- Already done, so not repeated: breadcrumbs, `Article` structured data, a written definition of five evidence labels with a component for them (no file uses it), and checks for links, duplicates, orphans, disclosure and page size.

## 2. How the site is put together

| Part | Where | What matters here |
|---|---|---|
| Content types | `src/content.config.ts` | Files, blog, tools, comparisons, ideas, solutions, founder and company profiles |
| Article page | `src/pages/files/[slug].astro` | Header, facts, in brief, body, copy box, sources, services, newsletter, related |
| Sources | `sources` list in each file's frontmatter | Title, URL, sometimes date and type. No ids, so nothing can point at one |
| Author | `author`, plain text | "AI Founder Files" on every file. No author profile exists |
| Structured data | `src/lib/schema.ts` | `Article` for files, `BlogPosting` for the blog. Author is the organisation |
| Spoke to the founder | Nowhere | Only in the closing note, in prose |
| Service copy | `src/data/services.json`, `src/data/service-terms.json` | The terms are a draft with gaps for you to fill |
| Spots left | `src/lib/founding-client.ts` | 5 total minus 0 taken, typed in by hand |
| PDFs | `issues/`, `public/sample/` | Made from the articles, so corrected files need new PDFs |

No database is involved in any task so far, so I don't expect any database scripts.

## 3. Every file

Words are for the body only. "No" under "Spoke to them" means the file says so itself.

| # | Founder | Date | Words | Sources | Spoke to them? | Says AI helped? |
|---|---|---|---|---|---|---|
| 1 | Sam Altman | 4 Oct 2026 | 2,751 | 21 | Not stated | No |
| 2 | Dario and Daniela Amodei | 11 Oct 2026 | 2,668 | 20 | Not stated | Yes |
| 3 | Winston Weinberg | 18 Oct 2026 | 2,540 | 22 | Not stated | No |
| 4 | Maarten (Road Exemptions) | 25 Oct 2026 | 2,977 | 5 | Not stated. Uses Create With's interview | Yes |
| 5 | Tony Dinh | 15 Nov 2026 | 3,469 | 21 | No | Yes |
| 6 | Matthew Gallagher | 22 Nov 2026 | 3,301 | 14 | No | Yes |
| 7 | Marc Lou | 29 Nov 2026 | 2,990 | 15 | No | Yes |
| 8 | Pieter Levels | 6 Dec 2026 | 2,913 | 24 | No | Yes |
| 9 | Maor Shlomo | 13 Dec 2026 | 2,872 | 21 | No | Yes |
| 10 | Danny Postma | 20 Dec 2026 | 2,958 | 24 | No | Yes |
| 11 | Hassan El Mghari | 27 Dec 2026 | 2,481 | 19 | No | Yes |
| 12 | Sabrina Ramonov | Due 3 Jan 2027 | 2,699 | 15 | No | No |
| 13 | Yasser Elsaid | Due 10 Jan 2027 | 2,451 | 13 | No | No |
| 14 | Ben Tossell | Due 17 Jan 2027 | 2,164 | 19 | No | No |

Files 1 to 4 have no fact-check verdict. The rest are signed off by a job title, not a person. Files 11 to 14 were checked by the same role that wrote them.

## 4. Figures that disagree

**Must fix**

| File | Problem | Plan |
|---|---|---|
| 11 Hassan | roomGPT: 12 million visitors (his site) and more than 4 million users (roomGPT's home page) | State both at first mention, with who says each. They count different things. The sources don't explain the gap, and the file will say so |
| 11 Hassan | Hallmark has "five times" roomGPT's stars. Hallmark's count is from GitHub, roomGPT's 10,000 is from his own site | Remove the comparison and the "biggest project" line that leans on it, unless both counts can be read on GitHub on the same day |
| 11 Hassan | The "2025 talk" has no source | Likely [this AI Engineer World's Fair 2025 talk](https://ai.engineer/talks/using-oss-models-to-build-ai-apps-with-millions-of-users). Open it, confirm, then cite |
| 2 Amodei | Claude arrived "about a year after ChatGPT". File 1 dates ChatGPT to 30 November 2022, under four months before | Correct it, with a dated note |
| 6 Gallagher | "On track" for $1.8 billion at "over $3 million a day". $3 million a day is about $1.1 billion a year | Say the two don't match without further growth |
| 5 Tony Dinh | A table says 8,000 new customers in 2025. The source's title appears to tie the figure to December 2025 | Open the source and use its wording |
| 8 Pieter Levels | March 2026 revenue is given for "that month", from a post dated 6 March | Call it a monthly rate |
| 8 Pieter Levels | Nomads is "$1 to sign up", and also "free" and "without a paywall" | Use one description |
| 10 Danny Postma | More than 250,000 customers, but 217,879 purchases | Check both sources. If neither explains it, say so |

**Smaller wording fixes**

- 7 Marc Lou: sixteen attempts and seventeen products; ShipFast at $3,338 and $3,000 for June 2026; DataFast at $15,800 and $16,187 for the end of 2025. Give each its date and source.
- 2 Amodei: "that same year his father died" doesn't say which year.
- 3 Winston Weinberg: the listed rounds add up to about $1.72 billion and the text says "more than $1.5 billion". The reason given for doubting the $400 million revenue figure is also weak.
- 6 Gallagher: the phone rang "a thousand times" and "more than a thousand times".
- 11 Hassan: Hallmark's 30,000 and 53,000 stars need their dates.

**Already explained in the text:** file 4 (dates), file 9 (user numbers), file 10 (team discount), file 13 (customers and staff). I found no unexplained figure conflicts in files 1, 12 or 14.

Every correction gets a dated note at the end of the file, as the site's own rules require.

## 5. Claims on the Proof page

No figure on the page links to evidence. The code says they "come from the owner". Anything you can't evidence comes off.

| Claim | What I could check | Plan |
|---|---|---|
| "Seven businesses" | The page lists five. Seven is right only if it counts this site and The Sova Studio | Say how many are shown |
| "Updated monthly" | No monthly process exists in the repo | Replace with the date of each figure |
| Hull Trades: 212 listings | **Wrong today.** Its own site says 188 | Use 188, dated and linked |
| Hull Trades: Premium £29 a month, locked for the first 25 | The £29 is right. Its site now offers a 12-month price hold to anyone joining before 31 January 2027, with no mention of 25 | Match it, and add its own "0 paying members, 30 December 2026" |
| Listen True Crime: 572 listings, 204 subscribers, 42% open rate, 5/5 AI answers | No date or evidence | Needs you |
| East Yorkshire Renovation: 14 enquiries, 5 quotes totalling £199,800 | Dated 29 December. No evidence | Label "quotes sent, not won". Needs you |
| East Yorkshire Renovation: lead system "live", follow-ups "dry-run" | Contradicts itself | Describe only what runs today. Needs you |
| East Yorkshire Renovation: £0 qualified enquiry value on 28 to 30 December | Dated. No evidence or explanation | Explain or remove |
| East Yorkshire Renovation: named in 6/10 AI answers | No date, questions or tool given | Needs you |
| Cleaners Hull: 39 prospects, prices from £20 | No date or evidence | Needs you |
| Soft Play Near Me | No evidence | Needs you |

The page says the businesses have the same owner, but never says "these are not client results".

## 6. Claims on the Services pages

| Claim | Evidence | Plan |
|---|---|---|
| "We" do the work | Nobody is named | Name you, once you confirm |
| Saves 5 hours a week by day 30, or a full refund | The FAQ says it is measured and agreed in writing, not how | Publish the method: time the task before, time it again after, same task and same volume |
| "Full refund" when setup is free | Not explained | Needs you: I suggest it covers the monthly fees paid in the guarantee period |
| Refunds for the audit, build and partnership | "Confirmed in writing" only | Needs you |
| Refunds for the teardown and retainer | None published | Needs you |
| "5 of 5 spots left" | Typed in by hand. No sign it is false | Keep only if you will update it with each signing |
| "We run this site on scheduled automations" | True. The workflows are in the repo | Keep |
| Delivery times, such as 3 working days for the teardown | Promises, not records | Keep only those you can meet |
| "Seven live businesses" (teardown page) | See section 5 | Match the Proof page |

**Founding Client and Retainer, one line each:**
- Founding Client, £300 a month: your first workflow built free, then one new one a month, for at least three months.
- Retainer, £300 a month: upkeep and one small automation a month, after a paid audit or build, with no minimum.

**Which to keep (task 17, your decision).** There are six paid offers. I recommend showing three: the **Founding Client**, the **£249 Audit** and the **£1,250 Build**. Offer the Retainer only after a build. Take the £99 Teardown and £5,000 Partnership off the page until there is a client result. Nothing goes until you say so.

## 7. Calls to action on a typical article

The same on all 11 live files:

| Where | Newsletter | Services |
|---|---|---|
| Inside the article page | 1 form | 3 links: one in the "Copy this" box, two in the services panel |
| Header and footer | 2 links | Menu links |

Files on early release also carry a second newsletter banner. The target is one newsletter prompt and one service link per article, not counting the site menu.

## 8. Status of each lead in the brief

| Task | Finding |
|---|---|
| 1, 3 Name a person | Confirmed |
| 2 AI use | Confirmed. Nine files mention it, five don't, and the policy needs a general statement |
| 4, 5 Citations | Confirmed |
| 6 Labels | Partly done. Five labels are defined but no file uses them |
| 7 Hassan figures | All three confirmed, plus the others in section 4 |
| 8 Build check | Confirmed missing |
| 9, 10 Box and free steps | Confirmed. The paid link sits inside the copy box |
| 11 Limits | Confirmed for services. The newsletter form is already single, apart from early releases |
| 12 Homepage | Partly right. It leads with the newest file, but the numbered list starts with Altman and Amodei. There is no "Start here" section to change, so I'd add one |
| 14 "Spoke to founder" label | Confirmed missing. No file qualifies today |
| 15, 16 Proof and Services | Confirmed, with more found |
| 18 Client story | Confirmed. The policy bars companies that paid us in the last 12 months, and no separate format exists |
| 19 Footer | Confirmed. The same list is also on the About page and in `llms.txt` |
| 20 Structured data | Mostly fine. `Article` is valid. Two documents wrongly say `NewsArticle` |
| 21 Thin pages | See section 10 |

## 9. Recommended reading order (task 12)

1. Maarten: one person rebuilding a real service business
2. Danny Postma: one product, sold simply
3. Tony Dinh: a small paid tool, built alone
4. Pieter Levels: many small products and plain methods
5. Marc Lou: launching often, failures included
6. Maor Shlomo: a solo start, though the sale is rare
7. Hassan El Mghari: a repeatable way to build, though most of it is free and he has a job
8. Winston Weinberg: useful on finding a problem, but heavily funded
9. Matthew Gallagher: a caution more than a model

Sam Altman and the Amodeis stay live, last, under "Behind the tools". When they publish, Ben Tossell and Sabrina Ramonov would go after Tony Dinh, and Yasser Elsaid after Pieter Levels.

"Start here" would show the first three. One caution: Maarten's file has only five sources and rests mainly on one interview.

## 10. Blog, tools and comparisons

Tool pages have short bodies (134 to 408 words) plus structured facts. Early recommendations, to be finished in Phase 5:

| Pages | Problem | Early recommendation |
|---|---|---|
| Automation tools post, Make vs n8n, Make, n8n | The same pricing in four places. The post and the comparison share the 12-step, 1,000-run example | Keep the worked example in the comparison and shorten the post |
| Solo founder stack pricing | Repeats prices from six tools | Keep as the one price round-up |
| beehiiv, Bolt.new, Framer, Make | Under 200 words of our own | Improve |
| Anthropic IPO | Still says trading is expected "around 19 November 2026" | Update. It also suits our readers less well |
| AI newsletter business idea | 210 words | Improve |

I don't recommend setting any page to noindex at this point, and won't change indexing without asking.

## 11. Plan

One commit per task. Nothing is merged or deployed.

**Phase 1: who is behind it.** Build the author profile, byline, author box and Person data so they stay off the page until your details are in. Rewrite the policy line about checking with founders, and add how AI is used and what a person checks.

**Phase 2: citations.** Give each source an id and add a short marker in the text, such as `[^source-id]`, that becomes a numbered link there and back. Add the three short labels. Cover all 14 files, since file 12 publishes on 3 January. Add the build check last, so it starts from a clean pass.

- A figure is linked only if the file already names its source or I have opened the source and found the figure.
- Anything else is marked "unconfirmed" and goes in `OWNER-TODO.md`.
- "Checked by us" is only for figures we read in a primary record, such as a filing or a live count. A founder's own post is a "founder's claim".

**Phase 3: usefulness.** The at-a-glance box, free steps, one newsletter prompt and one service link, the new homepage order, `INTERVIEW-KIT.md` and the "We spoke to the founder" label.

**Phase 4: Services and Proof.** Sections 5 and 6 above. Client stories get their own label, colour and address, no file number, and never appear among the files. A check will enforce that.

**Phase 5: search and tidying.** Footer links, metadata, PDFs for corrected files, and a final view on section 10.

**Main risks**
- Some sources can't be opened from here, or are behind paywalls. Expect some figures to end up "unconfirmed".
- Files that go live before this branch is merged will publish without citations.
- Three checklist items need you: a name, founder interviews and a client result. The site can't honestly score 8 without them.

## 12. What I need from you

None of this blocks the start. Missing items stay off the page.

1. Your name as it should appear, a photo, two or three lines of background, and any links.
2. What a person actually checks before a file is published, and who does it.
3. Refund terms for each paid service, and what the guarantee refunds when setup is free.
4. For each Proof figure: the date and where it comes from. Also what East Yorkshire Renovation's system does today.
5. Whether you will keep the "spots left" number up to date.
6. Which services to keep.

This repo is public, so send evidence containing customer details to me in the chat, not as a commit.

## 13. Checks on the unchanged site

| Check | Result |
|---|---|
| `astro check` | 0 errors, 0 warnings, 1 hint |
| Tests | 111 of 111 pass |
| Build | 77 pages |
| SEO, structured data, links, orphans, duplicates, affiliates, eligibility, page size | No problems |
| Editorial | No problems, 28 warnings, mostly figures with no link or named source |
| Outside links still working | Not tested. Most sites are blocked from this environment |
| `npm audit`, secret scan | Not run here. They run on the pull request |
