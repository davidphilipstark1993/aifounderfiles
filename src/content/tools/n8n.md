---
name: "n8n"
aliases: ["n8n.io", "n8n Cloud"]
vendor: "n8n"
website: https://n8n.io
category: [automation]
useCases:
  - "Execution-based workflow automation with unlimited steps per run"
  - "Building multi-step AI agents with native MCP client and server triggers"
  - "Self-hosted automation via Docker or Docker Compose"
  - "Combining visual nodes with custom JavaScript and Python code steps"
noCode: false
summary: "n8n is a fair-code automation platform with 2,000+ integrations; n8n Cloud bills per workflow execution, and a Community Edition can be self-hosted."
seoTitle: "n8n Pricing: Plans, Pros and Cons for Founders"
pricing:
  - { plan: "Starter (Cloud, billed annually, 2,500 executions/mo)", price: 20, currency: EUR, period: month, sourceUrl: "https://n8n.io/pricing/", verifiedDate: 2026-12-24 }
  - { plan: "Starter (Cloud, billed monthly, 2,500 executions/mo)", price: 24, currency: EUR, period: month, sourceUrl: "https://n8n.io/pricing/", verifiedDate: 2026-12-24 }
  - { plan: "Pro (Cloud, billed annually, 10,000 executions/mo, up to 50 concurrent runs)", price: 50, currency: EUR, period: month, sourceUrl: "https://n8n.io/pricing/", verifiedDate: 2026-12-24 }
  - { plan: "Business (Self-hosted, billed annually, 40,000 executions/mo)", price: 667, currency: EUR, period: month, sourceUrl: "https://n8n.io/pricing/", verifiedDate: 2026-12-24 }
freePlan: false
freeTrial: true
pros:
  - { text: "Cloud pricing is based on monthly workflow executions with unlimited steps, unlimited users, and unlimited workflows.", basis: documented, source: "https://n8n.io/pricing/" }
  - { text: "Includes JavaScript and Python code steps, HTTP/GraphQL requests, AI Agent nodes, and MCP client/server triggers on all cloud plans.", basis: documented, source: "https://n8n.io/pricing/" }
  - { text: "Community Edition can be self-hosted via Docker, npm, or Docker Compose under the fair-code Sustainable Use License.", basis: documented, source: "https://docs.n8n.io/hosting/" }
cons:
  - { text: "No free hosted cloud tier; Starter Cloud starts at €20/month billed annually.", basis: documented, source: "https://n8n.io/pricing/" }
  - { text: "Self-hosting requires managing your own server, database, environment variables, and upgrades.", basis: documented, source: "https://docs.n8n.io/hosting/" }
  - { text: "Smaller pre-built integration catalogue (2,000+ integrations) than Make's 3,500+ apps, though custom HTTP and code nodes cover gaps.", basis: documented, source: "https://n8n.io/integrations/" }
affiliate: { slug: n8n, programme: "n8n Cloud Affiliate Program", disclosed: true }
alternatives: [make]
usedBy: []
faq:
  - q: "Which n8n plan is cheapest?"
    a: "The cheapest hosted plan is Starter: €20/month billed annually, or €24/month billed monthly, for 2,500 executions a month. You can also host the Community Edition on your own server, which you then run and pay for."
  - q: "What is the n8n Business plan?"
    a: "Business costs €667/month billed annually and covers 40,000 executions a month. You host it yourself. Starter and Pro are the hosted n8n Cloud plans."
  - q: "How does n8n Cloud bill for workflows?"
    a: "According to n8n's pricing page, n8n Cloud bills per completed workflow execution with unlimited steps, unlimited workflows, and unlimited users. Starter Cloud is €20/month billed annually for 2,500 executions/month."
  - q: "Does n8n have a free cloud plan or self-hosted option?"
    a: "n8n Cloud does not offer a free hosted tier (it offers a free trial), but its Community Edition can be self-hosted via Docker, npm, or Docker Compose under the fair-code Sustainable Use License."
  - q: "Does n8n support AI agents and MCP?"
    a: "Yes. All n8n Cloud plans include AI Agent nodes, inline JavaScript and Python code steps, and native MCP client and server triggers."
status: published
publishDate: 2026-12-18
updatedDate: 2026-12-24
lastVerified: 2026-12-24
factCheck:
  verdict: PASS
  checkedBy: "AI Founder Files Lead (primary-source verification)"
  checkedDate: 2026-12-24
sources:
  - { title: "n8n Plans and Pricing", url: "https://n8n.io/pricing/", accessed: 2026-12-24, type: primary }
  - { title: "n8n Self-Hosting Documentation", url: "https://docs.n8n.io/hosting/", accessed: 2026-12-24, type: primary }
  - { title: "n8n Community License (Sustainable Use License)", url: "https://docs.n8n.io/sustainable-use-license/", accessed: 2026-12-24, type: primary }
  - { title: "n8n Integrations Directory", url: "https://n8n.io/integrations/", accessed: 2026-12-24, type: primary }
---

## Why technical and AI-first founders choose n8n

n8n is built for workflows that outgrow pure drag-and-drop tools. Every cloud plan on [n8n's pricing page](https://n8n.io/pricing/) includes unlimited users, unlimited workflows, AI Agent nodes, MCP client and server triggers, and inline JavaScript or Python code steps. Because n8n bills per **completed workflow execution** rather than per individual module step, a 25-step AI research and enrichment pipeline counts as one execution — making complex agentic workflows far more predictable to budget.

## Cloud vs self-hosted Community Edition

Founders who do not want to maintain servers can start on n8n Cloud Starter at €20/month (billed annually) for 2,500 executions and 5 concurrent runs, or Pro at €50/month (billed annually) for 10,000 executions, up to 50 concurrent runs, and 7 days of insights. Paying monthly instead of annually, Starter is €24/month. Technical founders comfortable with Docker can self-host the [Community Edition](https://docs.n8n.io/hosting/) under n8n's fair-code [Sustainable Use License](https://docs.n8n.io/sustainable-use-license/), which also unlocks bash script execution and custom community nodes.

## Comparing n8n and Make

For a criterion-by-criterion breakdown of pricing, billing units, integrations, and AI agent tooling, read [Make vs n8n for Solo AI Founders](/compare/make-vs-n8n/).

## Which plan fits a solo founder? (checked 24 December 2026)

According to [n8n's pricing page](https://n8n.io/pricing/), Starter allows a maximum execution duration of 5 minutes and 5 concurrent executions, while Pro raises those limits to 40 minutes and up to 50 concurrent executions. For most solo founders running scheduled or webhook-triggered automations, Starter's 2,500 executions a month is the sensible starting point. Move to Pro when individual runs regularly exceed 5 minutes or many runs start at the same moment.

Because billing is per completed execution, the number that matters is how many times your workflows run, not how many steps they contain. Our guide to the [best no-code AI automation tools for solopreneurs](/blog/best-no-code-ai-automation-tools-solopreneurs-2026/) works through three monthly workloads and compares executions, Make credits, and Bolt.new tokens side by side.

## Where n8n fits in a solo business

- Selling automation to clients: see our [No-Code AI Automation Agency guide](/ideas/no-code-ai-automation-agency/).
- Building a small AI product and automating onboarding or support around it: see our [AI Micro-SaaS guide](/ideas/ai-micro-saas-wrapper/).
- Budgeting the whole stack: see the [Solo AI Founder Stack pricing guide](/blog/solo-ai-founder-stack-pricing-2026/).

*Disclosure: AI Founder Files has been accepted into the n8n Cloud affiliate programme. This does not affect our assessment, pricing, or comparisons.*

[Subscribe to the weekly AI Founder Files briefing](/subscribe/) for one sourced founder case study every Sunday.
