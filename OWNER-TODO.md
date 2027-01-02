# Owner to-do

Things only you can supply or decide, most important first. Nothing here has been guessed or filled in on the site. This repository is public, so don't paste customer details or private evidence into it.

## 0. Letting agent posts (drafts, added 1 January 2027)

Nothing here is published. A post can't go live while it still has a `[DAVID: …]` note: the build fails. When a post's notes are gone, it also needs a fact-check verdict (`factCheck`) and `draft: false`. It then goes live on its `publishDate`.

Most important first:

- [ ] **Post 3, condensation or a leak:** are the signs in the table right, and would you change any row from what you see on surveys? I wrote it from government guidance and general trade knowledge, not from your jobs
- [ ] **Post 3:** which damp or surveying qualifications do you hold, if any? The government guidance tells agents to look for them
- [ ] **Post 2, what to ask a tenant:** would you add or cut any question, especially for damp and roofs?
- [ ] **Post 1, damp log:** what one detail is most often missing when an agent sends you a damp job?
- [ ] **Post 2:** can you describe one job where missing details meant a second visit or the wrong parts? No names or addresses
- [ ] **Post 3:** can you describe a job where the first guess at the cause was wrong? No names or addresses
- [ ] **Dates:** confirm 6, 14, 21 and 28 January 2027. They're in each draft as targets
- [ ] **Author line on all five posts:** is this right? "David also carries out damp surveys and repairs for letting agents, through his renovation and damp firm in Hull."
- [x] **The renovation write-up:** live at `/proof/renovation-enquiries/`
- [ ] **Post 5, 30 days of AI replies:** the Proof page now says automatic first replies go to real customers, and later follow-ups are still in test. Confirm the day the 30 days started, and that every reply since then counts
- [ ] **Post 5:** on what date did the measurements start and end? Log each enquiry in `ENQUIRY-TIME-LOG.csv`. Use numbers only, because this repository is public
- [ ] **Post 4, software or a service:** how many hours of an agent's time does your setup take, from a real job or test?
- [ ] **Post 4:** do you have any business link with Fixflo, Tenote or Lettie that should be disclosed?
- [ ] **Post 4:** check every price again on the day it's published
- [ ] Before each post goes live, check the two Awaab's Law links in Post 1 for a government response

## 0c. Phase 1 batch (added 2 January 2027)

- [ ] **Read the three new articles before you merge:** `/solutions/invoice-chasing/`, `/blog/how-founders-use-claude/` and `/blog/how-founders-use-chatgpt/`. The reminder dates in the invoice guide are our suggestion. Change them if you do it differently.
- [ ] **The new late payment law.** A bill went to Parliament in May 2026. We couldn’t open Parliament’s website to see how far it has got. If it has passed, the UK section of the invoice guide needs updating.
- [ ] **Sabrina Ramonov** isn’t in the Claude article because her file goes live on 3 January. Ask for her to be added after that.
- [ ] **Landlord register.** The dates on `/ai-for-letting-agents/` were checked on 2 January 2027. Check them again each time a region’s deadline passes.

## 0b. The new hubs and eight articles (added 2 January 2027)

- [ ] Read the eight articles and the hub pages before you merge. Merging puts them live under your name
- [ ] **Customer enquiries guide:** is it still true that every price waits for your approval, and that no customer has had an automatic follow-up? It's written from `/proof/renovation-enquiries/`
- [ ] **Customer enquiries guide:** can you time ten enquiries from first message to quote? Then your saving can be called measured instead of estimated
- [ ] **AI automation cost:** the Make prices were last checked on 18 December 2026. Make blocks our checker, so open https://www.make.com/en/pricing and confirm Free (1,000 credits) and Core ($12 for 10,000)

## 1. Who you are (blocks the score)

Your name now shows in the byline, author box, About, Services and Proof pages, and structured data. The details live in `src/data/author.json`. Still missing:

- [x] Name, role and background (1 January 2027)
- [ ] Photo of you
- [ ] One or two links that prove it's you
- [x] What a person checks: David reads and checks every article before it's published (1 January 2027)

## 2. First-hand evidence (blocks the score)

- [ ] Interview at least three founders, using `INTERVIEW-KIT.md`. Maarten, Tony and Danny are good first choices
- [ ] One real client result, with written permission. Use `src/content/client-stories/_template-client-story.md`

## 3. Service terms (blocks the score)

- [x] Refund terms for the Audit, Build and Retainer (agreed 1 January 2027)
- [x] Using the guarantee also ends the three-month minimum (agreed 1 January 2027)
- [ ] Confirm the way the 5 hours a week is measured, as written on `/services/`
- [ ] Fill in the `[OWNER: …]` gaps in `src/data/service-terms.json`: legal name and address, failed payments, ending a Founding Client agreement, onboarding-fee refunds, consumers, data processing and liability. Consider advice on the last three
- [ ] Each month, check `spotsTaken` in `src/data/services.json` and change `spotsCheckedOn`. The spots line disappears if the date is more than 45 days old

## 4. Services (decided 1 January 2027)

On sale: Founding Client, Audit and Build. The Retainer is offered only after a Build. The Teardown and the Partnership are withdrawn.

- [ ] In Stripe, turn off the Retainer's public payment link (the £300 monthly one). The site no longer links to it, but anyone who has the address can still pay. Skip this if you want to send it to Build customers yourself

## 5. Blog, Tools and Comparisons

- [ ] Read `docs/SECTIONS-REVIEW.md` and say which merges or improvements you want. Nothing has been set to noindex

## 6. Before the next files go live

- [ ] **Upload the new PDF** for Sabrina Ramonov (`issues/file-012-sabrina-ramonov-blotato.pdf`) on the admin page. The one uploaded before 1 January has the old figures
- [ ] **3 January, Sabrina Ramonov:** open the Inc. article. A search extract says "the million" is money from her personal brand, not Blotato
- [ ] **10 January, Yasser Elsaid:** check whether Chatbase is now based in New York. One February 2026 article says so; the file says Toronto
- [ ] **17 January, Ben Tossell:** open the LinkedIn article behind the 80% figure, which is the file's "number to remember"

## 7. Figures marked "unconfirmed" on the site

Find a source and add it, or cut the figure. Links are where a search suggested the figure appears; nobody has opened them.

- **sam-altman**
  - [ ] $76,000 salary. [Fortune](https://fortune.com/2025/08/21/openai-billionaire-ceo-sam-altman-new-valuation-personal-finance-zero-equity-salary-investments/) has $76,001
  - [ ] Microsoft's $1 billion in 2019. [YourStory](https://yourstory.com/2019/07/artificial-intelligence-microsoft-elon-musk-openai-funding)
  - [ ] "Close to a billion" weekly users
  - [ ] OpenAI Foundation 26%, Microsoft 27%. [OpenAI](https://openai.com/our-structure/)
  - [ ] $180 million into Retro Biosciences. [MIT Technology Review](https://www.technologyreview.com/2023/03/08/1069523/sam-altman-investment-180-million-retro-biosciences-longevity-death/)
- **amodei-siblings**
  - [ ] Each co-founder owns about 1.6%. [Forbes](https://www.forbes.com/sites/richardnieva/2026/05/29/anthropics-cofounders-worth/)
  - [ ] Annualised revenue of $65 billion by July. [Bloomberg](https://news.bgov.com/financial-accounting/anthropic-revenue-run-rate-surpasses-65-billion-ahead-of-ipo)
  - [ ] OpenAI seeking money at $1.4 trillion
- **marc-lou-portfolio**
  - [ ] ShipFast launch prices of $49 and $69 (in two places). One search result gave $129 and $149
- **maarten-road-exemptions**
  - [ ] Intercom at €65 a month, and over €900 later. Possibly in the paid part of the case study
- **danny-postma-headshotpro**
  - [ ] Headlime sold for "over a million dollars"
- **winston-weinberg**
  - [ ] Harvey's minimum number of seats

## 8. Figures cited, but not seen again on 1 January

X, LinkedIn, Forbes, Inc. and others block automated reading. These figures are cited because the file already named the source. Spot-check the ones you rely on most.

- [ ] Marc Lou: the whole monthly income table (Streakr and his dashboard)
- [ ] Pieter Levels: figures from his X bio
- [ ] Tony Dinh: whether 8,000 customers covers December or all of 2025
- [ ] Ben Tossell: everything from the two LinkedIn articles, and partner prices
- [ ] Medvi: every source was seen only in search extracts or reprints. This file makes serious allegations, so check it first
- [ ] Danny Postma: the podcast quotations

## 9. Fairness and freshness

- [ ] **Sam Altman:** the file gives only Paul Graham's account of his leaving Y Combinator. Wikipedia, citing the New Yorker, says Graham was "unambiguous that Altman was removed". Consider adding it
- [ ] **Sam Altman:** one June 2026 article says he received OpenAI shares in October 2025. The file's "number to remember" is $0
- [ ] **Amodei siblings:** an update at the top covers the stock-market listing, but the rest describes October 2026. A California ruling on 27 August 2026 is also missing
- [ ] **Medvi:** consider asking the company for comment

## 10. Proof page figures taken down

Each had no date, no source or no clear meaning. Send a date and where it came from to put one back.

- [ ] Listen True Crime: subscriber counts, open rate, social media and sponsor pipeline figures
- [ ] East Yorkshire Renovation: value of qualified leads. The page says automatic first replies are live and later follow-ups are still in test. Update it when that changes
- [ ] Soft Play Near Me: hire company count. The listings and search figures shown are from your records and could not be checked
- [ ] Cleaners Hull: prospect count and £20 figure
- [ ] The Sova Studio: no figures supplied, so it isn't on the page
- [ ] AI-visibility scores for all sites: say who measured them and how

## 11. Smaller things

- [ ] Did AI help draft files 1, 3, 12, 13 and 14? The general statement covers all files, but these don't say so themselves
- [ ] Close pull request #34, which is out of date
- [ ] Review the four moderate Dependabot alerts on `main`
