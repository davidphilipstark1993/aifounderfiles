---
# TEMPLATE — copy this file to start a new Founder File.
# Rename it to the slug you want in the URL (e.g. `acme-ai.md` → /files/acme-ai/),
# replace every [bracketed placeholder], and set `draft: false` to publish.
title: "How [Founder name] is building [Company]"
# The H1 on the website: must include the founder's name and "AI". `title` stays the issue title (PDF, email, cards).
headline: "How [Founder name] uses AI to build [Company]"
standfirst: "[One-line standfirst: the problem, the product and what makes this company worth a file.]"
# Search title, 60 characters or fewer: "How [Name] uses AI to build [Company]" where the file supports it. Avoid "AI founder" / "AI cofounder".
seoTitle: "How [Founder name] uses AI to build [Company]"
# Meta description, 155 characters or fewer, unique to this file.
metaDescription: "[What they built, how AI helps, and the one number or lesson that makes someone click.]"
# One line for /founders/: how this founder uses AI, taken only from what the file says.
aiUseCase: "[e.g. Built the app with Claude Code and answers customers with a chatbot.]"
# coverage: behind-the-tools   # only for the people who make the AI tools (OpenAI, Anthropic)
fileNumber: 1
publishDate: 2026-10-04
# updatedDate: 2026-10-11
author: "[Author name]"
founder:
  name: "[Founder name]"
  role: "[Role, e.g. Co-founder and CEO]"
  # linkedin: "https://www.linkedin.com/in/[handle]/"
company:
  name: "[Company]"
  website: "https://example.com"
  founded: "[Year]"
  hq: "[City]"
  sector: "[AI / Sector]"
  stage: "[Stage, e.g. Seed]"
  funding: "[£ amount or Undisclosed]"
  businessModel: "[How it makes money, in a few words]"
# pillar picks the topic hub: founder-files | company-files | how-they-built-it | business-models
pillar: "founder-files"
tags: ["[tag-one]", "[tag-two]"]
# heroImage:
#   src: ../../assets/[company]-hero.jpg
#   alt: "[Describe the image for people who can't see it]"
# "At a glance" box. Delete any line the sources don't cover (built and copy are required).
atAGlance:
  built: "[What they built, in one sentence]"
  cost: "[What it cost, with a marker: $500[^announcement]]"
  tools: "[Tools they used]"
  firstCustomer: "[Time to first customer]"
  copy: "[The one thing a beginner can copy]"
# "What you can copy": 3 to 7 free steps. Never mention a paid service here.
copySteps:
  - "**[Do this.]** [One or two sentences.]"
  - "**[Do this.]** [One or two sentences.]"
  - "**[Do this.]** [One or two sentences.]"
# Sources: each needs an id. Cite one in the text as [^id], or with a label: [^id:claim], [^id:reported], [^id:checked].
# No source for a figure? Write [^unconfirmed] and list it in OWNER-TODO.md. See docs/CONTENT.md.
sources:
  - id: announcement
    title: "[Source title, e.g. Company announcement]"
    url: "https://example.com/source-1"
  - id: interview
    title: "[Source title, e.g. Founder interview]"
    url: "https://example.com/source-2"
draft: true
---

[Opening paragraph: the scene or the claim that makes a reader want to keep going. Say what the company does in plain English by the end of the second paragraph.]

[Second paragraph: why now, and why this founder.]

<!--
EVIDENCE LABELS (see /editorial-policy/#evidence). Attribute every number in the sentence that carries it:
  Confirmed ............ "According to its Series B announcement, ..." (primary source)
  Company-reported ..... "The company says ... ; we could not verify this." (claim, attributed)
  Independently reported "TechCrunch reported ..." (name the outlet)
  Estimate ............. "Contrary Research estimates ..." (always the word "estimate")
  Our view ............. "Our read: ..." (opinion, written as ours)
Never write a revenue, customer, funding or growth figure, or a quote, that is not in a listed source.
Use only the sections below that fit this company; delete the rest.
-->

## The short version

- **Who:** [Founder name], [role] at [Company].
- **What:** [One sentence on the product.]
- **Why it matters:** [One sentence on the stakes.]
- **The number to remember:** [A verified figure, with its source in the list below.]

## The founder

[Background: where [Founder name] worked before, what they saw there, and why they left to build [Company]. Stick to what can be sourced.]

> "[A direct quote, only if you have it on the record and can source it.]"

## The problem

[What was broken, who felt it, and how it was being solved before [Company] existed.]

## The product

[What it does and how it works, at the level a smart non-specialist can follow. Say what it does not do.]

## The funding

[Who has backed [Company], when, and how much, where this is public. Write "Undisclosed" in the fact box where it is not.]

## The business model

[How [Company] makes money today, who pays, and what the unit economics would need to look like to work.]

## Customers and distribution

[How [Company] finds customers and gets the product in front of them: sales motion, channels, partnerships, pricing page. Attribute anything the company says about its own traction.]

## Competitors and defensibility

[Who else does this, what stops a bigger rival or a model provider copying it, and where the moat is thin. Label this as our view.]

## What could go wrong

[The strongest case against. Competitors, dependencies, regulation, and anything the company declined to answer.]

## Lessons for founders

[Two or three takeaways another founder could act on. Label them as our view.]

## What to watch

[Two or three concrete things that will tell us whether this is working over the next 6 to 12 months.]
