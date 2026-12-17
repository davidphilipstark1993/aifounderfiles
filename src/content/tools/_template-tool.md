---
# A tool page. Every price links to the vendor's pricing page and must be re-verified every 90 days
# (CI fails after that). Each pro/con says how we know: tested (we used it), documented (vendor docs)
# or reported (someone else said so), with a link. No ratings or scores unless we tested it.
name: "[Tool]"
aliases: []
vendor: "[Company that makes it]"
website: https://…
category: [ai-assistants]          # from src/data/tool-categories.ts
useCases: []
noCode: true
summary: "[Two or three sentences: what it does and who it's for.]"
pricing: []                        # - { plan: Pro, price: 20, currency: USD, period: month, sourceUrl: https://…/pricing, verifiedDate: 2026-12-17 }
# freePlan: true
# freeTrial: true
pros: []                           # - { text: "…", basis: documented, source: https://… }
cons: []
# affiliate: { slug: tool-name, programme: "[Programme]", disclosed: true }   # needs an approved row in the affiliate registry
alternatives: []                   # tool slugs
usedBy: []                         # - { founder: founder-slug, file: sam-altman, note: "…" }
status: draft
lastVerified: 2026-12-17
sources:
  - { title: "[Pricing page]", url: "https://…", accessed: 2026-12-17, type: primary }
  - { title: "[Docs]", url: "https://…", accessed: 2026-12-17, type: primary }
---

[Optional longer body: how founders in our files use it, set-up notes. Every claim sourced.]
