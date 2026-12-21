---
name: "Make"
aliases: ["Make.com", "Integromat"]
vendor: "Make"
website: https://www.make.com
category: [automation, no-code-builders]
useCases:
  - "Visual no-code workflow automation across SaaS apps"
  - "Connecting AI models to 3,500+ third-party integrations"
  - "Building conversational automations and AI agents with Maia"
  - "Exposing scenarios to external AI assistants via Make MCP Server"
noCode: true
summary: "Make is a visual no-code automation platform connecting 3,500+ apps and AI models through drag-and-drop scenarios, with a free starter tier."
pricing:
  - { plan: "Free (1,000 credits/mo)", price: 0, currency: USD, period: month, sourceUrl: "https://www.make.com/en/pricing", verifiedDate: 2026-12-18 }
  - { plan: "Core (10,000 credits/mo)", price: 12, currency: USD, period: month, sourceUrl: "https://www.make.com/en/pricing", verifiedDate: 2026-12-18 }
  - { plan: "Pro (10,000 credits/mo)", price: 21, currency: USD, period: month, sourceUrl: "https://www.make.com/en/pricing", verifiedDate: 2026-12-18 }
  - { plan: "Teams (10,000 credits/mo)", price: 38, currency: USD, period: month, sourceUrl: "https://www.make.com/en/pricing", verifiedDate: 2026-12-18 }
freePlan: true
pros:
  - { text: "Free plan includes 1,000 credits/month, 3,500+ apps, routers, filters, and Maia AI builder.", basis: documented, source: "https://www.make.com/en/pricing" }
  - { text: "Make MCP Server is included across all plans, including Free.", basis: documented, source: "https://www.make.com/en/pricing" }
  - { text: "Core plan ($12/month for 10,000 credits) unlocks unlimited active scenarios, 1-minute scheduling, and Make API access.", basis: documented, source: "https://www.make.com/en/pricing" }
cons:
  - { text: "Usage is metered per credit (each module action counts as one credit), so multi-step loops can consume credits quickly.", basis: documented, source: "https://www.make.com/en/pricing" }
  - { text: "Free tier limits scheduled scenarios to a 15-minute minimum interval between runs.", basis: documented, source: "https://www.make.com/en/pricing" }
  - { text: "No self-hosted option; all scenarios run on Make's managed cloud.", basis: documented, source: "https://www.make.com/en/product" }
alternatives: [n8n]
usedBy: []
faq:
  - q: "How does Make's credit billing work?"
    a: "According to Make's pricing page, each module action inside a scenario (such as fetching an email or writing a row) consumes one credit. The Free plan includes 1,000 credits/month, and Core includes 10,000 credits/month for $12/month."
  - q: "Does Make have a free plan and MCP support?"
    a: "Yes. Make's Free plan includes 1,000 credits/month, access to 3,500+ apps, the Maia AI builder, and the Make MCP Server, with scheduled scenarios limited to a 15-minute minimum interval."
  - q: "Can you self-host Make?"
    a: "No. Make is a managed cloud platform with no self-hosted edition. Founders who want self-hosted Docker automation typically compare Make against n8n's Community Edition."
status: published
publishDate: 2026-12-18
lastVerified: 2026-12-18
factCheck:
  verdict: PASS
  checkedBy: "AI Founder Files Lead (primary-source verification)"
  checkedDate: 2026-12-18
sources:
  - { title: "Make Pricing & Subscription Packages", url: "https://www.make.com/en/pricing", accessed: 2026-12-18, type: primary }
  - { title: "Make Product Overview", url: "https://www.make.com/en/product", accessed: 2026-12-18, type: primary }
---

## Why solo AI founders use Make

Make sits between simple two-step connectors and developer-heavy workflow engines. Its visual canvas lets a solo founder wire up webhooks, HTTP calls, routers, and AI steps without provisioning infrastructure. According to [Make's product page](https://www.make.com/en/product), scenarios can be built by dragging modules onto the canvas or by prompting Maia, Make's conversational builder, and then refining the resulting workflow visually.

## Pricing mechanics to watch

Make charges by monthly **credits** rather than per whole workflow run. On [Make's pricing page](https://www.make.com/en/pricing), each module action in a scenario — such as fetching an email or writing a spreadsheet row — consumes one credit. For simple 3-to-5-module automations, the Core tier at $12/month for 10,000 credits is inexpensive. For agentic loops or large batch jobs that iterate over hundreds of records, per-module credit consumption scales much faster than execution-based billing (see our [Make vs n8n comparison](/compare/make-vs-n8n/)).

## Who should skip it

If you need to self-host workflows for data residency, run custom Python or bash scripts inside steps, or execute high-step-count AI agent loops at a predictable flat cost per run, [n8n](/tools/n8n/) is usually a better fit.
