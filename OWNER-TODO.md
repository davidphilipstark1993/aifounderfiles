# Owner to-do

Things only you can supply or decide, most important first. Nothing here has been guessed or filled in on the site. This repository is public, so don't paste customer details or private evidence into it.

## 1. Who you are (blocks the score)

Fill in `src/data/author.json`. The byline, author box, About page, Services page and structured data then appear by themselves. While `name` is blank they stay hidden.

- [ ] Name, as you want it shown
- [ ] Role, and a short background you're happy to publish
- [ ] Photo of you
- [ ] One or two links that prove it's you
- [ ] `humanChecks`: what a person really does before a file is published. Until you say, the site makes no claim about this

## 2. First-hand evidence (blocks the score)

- [ ] Interview at least three founders, using `INTERVIEW-KIT.md`. Maarten, Tony and Danny are good first choices
- [ ] One real client result, with written permission. Use `src/content/client-stories/_template-client-story.md`

## 3. Service terms (blocks the score)

- [ ] Refund terms for every paid service. The site now says what the guarantee refunds (the first month's £300), and tells buyers to get refund terms in writing for the rest
- [ ] Does using the guarantee also end the three-month minimum?
- [ ] Confirm the way the 5 hours a week is measured, as written on `/services/`
- [ ] Fill in the `[OWNER: …]` gaps in `src/data/service-terms.json`: legal name and address, failed payments, notice, refunds, consumers, data processing and liability. Consider advice on the last three
- [ ] That file says monthly services have "no long-term lock-in", but the Founding Client offer has a three-month minimum. Decide which is right
- [ ] Each month, check `spotsTaken` in `src/data/services.json` and change `spotsCheckedOn`. The spots line disappears if the date is more than 45 days old

## 4. Which services to keep (your decision; nothing has been removed)

Recommendation: show three.

| Service | Recommendation | Why |
|---|---|---|
| Founding Client, £300 a month | **Keep, and lead with it** | It's how you get the first client result |
| AI Operations Audit, £249 | **Keep** | A small, clear first step |
| Workflow build, from £1,250 | **Keep** | The natural next step after the audit |
| Retainer | **Offer only after a build** | It makes little sense to a new visitor |
| Teardown, £99 | **Take down for now** | It overlaps with the audit |
| Partnership, £5,000 | **Take down until there's a client result** | The highest price with the least proof |

- [ ] Say which to keep. Removed pages would get a 301 redirect to `/services/`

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
- [ ] East Yorkshire Renovation: value of qualified leads. Also confirm what runs today: the page says a person replies to photo enquiries and automated follow-ups are still being tested
- [ ] Soft Play Near Me: hire company count. The listings and search figures shown are from your records and could not be checked
- [ ] Cleaners Hull: prospect count and £20 figure
- [ ] The Sova Studio: no figures supplied, so it isn't on the page
- [ ] AI-visibility scores for all sites: say who measured them and how

## 11. Smaller things

- [ ] Did AI help draft files 1, 3, 12, 13 and 14? The general statement covers all files, but these don't say so themselves
- [ ] Close pull request #34, which is out of date
- [ ] Review the four moderate Dependabot alerts on `main`
