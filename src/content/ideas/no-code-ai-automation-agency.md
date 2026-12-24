---
title: "No-Code AI Automation Agency With Make and n8n"
summary: "Build a lean service business automating lead routing, admin, and content workflows for small businesses using Make, n8n, and AI APIs."
searchIntent: "how to start a no-code ai automation agency using make and n8n"
startupCost:
  band: "<£100"
  notes: "Make Free (1,000 credits/mo) or Core ($12/mo), n8n Starter Cloud (€20/mo billed yearly) or self-hosted Docker, plus a Framer Free or Basic ($10/mo yearly) site (verified Dec 2026)."
skillLevel: intermediate
codingRequired: false
timeToFirstRevenue: "unknown"
monetisation: [service, affiliate]
tools: [make, n8n, framer, bolt-new]
evidence:
  - { type: founder-file, ref: maarten-road-exemptions, label: Company-reported, text: "Maarten automated a five-year manual road-exemption admin workflow and stressed that understanding the underlying process comes before the tools." }
  - { type: source, url: "https://www.make.com/en/pricing", label: Confirmed, text: "Make Core starts at $12/month for 10,000 credits/month with unlimited active scenarios and Make MCP Server access." }
  - { type: source, url: "https://n8n.io/pricing/", label: Confirmed, text: "n8n Cloud Starter starts at €20/month billed yearly for 2,500 workflow executions with unlimited steps and AI Agent nodes." }
risks:
  - "Selling generic 'AI automation' without knowing a client's real operational bottleneck leads to fragile workflows nobody uses."
  - "Third-party API changes, rate limits, and model cost spikes require clear maintenance retainers and error alerting."
  - "Client data privacy and credential handling must be scoped cleanly—ideally running inside the client's own Make or n8n accounts."
steps:
  - name: "Choose one repeatable back-office bottleneck"
    text: "Focus on a measurable, high-friction workflow such as inbound lead qualification, invoice/form triage, or CRM enrichment for a single industry."
  - name: "Map the manual process before touching tools"
    text: "Document every input, exception, and approval step on paper first so you automate a working process rather than codifying broken habits."
  - name: "Pick Make or n8n based on workflow shape"
    text: "Use Make for fast visual integrations and simpler linear scenarios; use n8n when clients need multi-step AI agent loops, inline JS/Python, or self-hosted data control."
  - name: "Build a live demo and lean landing page"
    text: "Publish a clear offer page on Framer and optionally prototype a lightweight client dashboard or intake portal with Bolt.new."
  - name: "Deliver inside client-owned accounts with a maintenance retainer"
    text: "Deploy scenarios on the client's own billing account so they own their infrastructure, and offer a monthly monitoring and iteration retainer."
faq:
  - q: "Do I need to know how to code to start an AI automation agency?"
    a: "No. Both Make and n8n offer visual workflow builders with pre-built app connectors. Basic familiarity with JSON, webhooks, and API keys helps when troubleshooting edge cases, and n8n also allows optional inline JavaScript or Python."
  - q: "Should an automation agency use Make or n8n?"
    a: "Make bills per credit (each module action uses a credit), starting at $0 Free (1,000 credits/month) and $12/month Core (10,000 credits/month). n8n Cloud bills per completed workflow execution with unlimited steps starting at €20/month billed yearly (Starter, 2,500 executions), and also offers a self-hosted Community Edition. Multi-step AI loops often favour n8n's per-execution pricing."
  - q: "How much does it cost to set up a solo automation agency stack?"
    a: "Verified December 2026 software costs can stay under £100/month: Make Free ($0) or Core ($12/month), n8n Starter Cloud (€20/month billed yearly), and a Framer Basic site ($10/month billed yearly), excluding LLM API usage and domain registration."
status: published
updatedDate: 2026-12-24
lastVerified: 2026-12-24
factCheck:
  verdict: PASS
  checkedBy: "AI Founder Files Lead (primary-source verification)"
  checkedDate: 2026-12-24
sources:
  - { title: "Make Pricing & Subscription Packages", url: "https://www.make.com/en/pricing", accessed: 2026-12-24, type: primary }
  - { title: "n8n Plans and Pricing", url: "https://n8n.io/pricing/", accessed: 2026-12-24, type: primary }
  - { title: "Framer Pricing", url: "https://www.framer.com/pricing/", accessed: 2026-12-24, type: primary }
  - { title: "Bolt.new Plans & Pricing", url: "https://bolt.new/pricing", accessed: 2026-12-24, type: primary }
---

Small businesses rarely want "AI" for its own sake—they want fewer hours spent copying data between forms, inboxes, spreadsheets, and CRMs. A lean no-code AI automation agency packages that operational relief into fixed-scope workflow builds plus optional monthly maintenance, without requiring venture funding or a large engineering team.

## Why process clarity beats tool hype

In [File #004](/files/maarten-road-exemptions/), Dutch solo founder Maarten ran his road-traffic exemption business on Google Forms for five years before rebuilding the software with AI. His core lesson applies directly to client automation work: the hard part was understanding every edge case of the process first, not generating the workflow.

## Choosing your core delivery stack

Compare the two primary workflow engines in [Make vs n8n](/compare/make-vs-n8n/), or inspect full verified pricing on [Make](/tools/make/) and [n8n](/tools/n8n/). For client-facing landing pages and rapid custom portals, see [Framer](/tools/framer/) and [Bolt.new](/tools/bolt-new/), or review the full monthly cost breakdown in our [Solo AI Founder Stack pricing guide](/blog/solo-ai-founder-stack-pricing-2026/).

Looking for another zero-code business model? Compare this service path with our [AI Newsletter Business guide](/ideas/ai-newsletter-business/), or [subscribe to AI Founder Files](/subscribe/) for one sourced founder case study every Sunday.

## Pricing client work around billing units (updated 24 December 2026)

Before quoting a client, estimate their monthly usage in the platform's own billing unit. Make counts each module action as one credit, while n8n Cloud counts each completed workflow run as one execution with unlimited steps. A short lead-routing scenario favours Make's lower entry price; a long AI workflow that runs often can use far fewer n8n executions than Make credits. Our guide to the [best no-code AI automation tools for solopreneurs](/blog/best-no-code-ai-automation-tools-solopreneurs-2026/) shows the arithmetic for three monthly workloads, and [Make vs n8n](/compare/make-vs-n8n/) compares the platforms criterion by criterion. Where possible, run client workflows in the client's own account so usage costs stay with them.

## Agency or product?

An agency sells your time and expertise; a product sells software repeatedly. If you are weighing the second route, read our [AI Micro-SaaS guide](/ideas/ai-micro-saas-wrapper/), which draws on how Tony Dinh, Danny Postma, and Pieter Levels built products on other companies' AI models.
