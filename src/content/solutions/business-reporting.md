---
kind: workflow
title: "How to automate a weekly business report you can trust"
seoTitle: "Automated Business Reporting for Small Teams"
description: "How to automate a weekly business report: the figures to include, how to label missing data, and the real reporting workflow this publication uses."
searchIntent: "automated business reporting small business"
audience: "Owners who copy the same figures into a spreadsheet every week"
useCase:
  text: "AI Founder Files gets a report from its own systems every Monday: traffic, newsletter sign-ups and link clicks. A second list shows articles that are due another check. Nobody compiles them by hand."
  label: Confirmed
steps:
  - { name: "Write down the decisions", text: "List the decisions you make each week, then the one figure behind each. Ours include which article to update and which page to improve. A figure that changes no decision stays out.", check: "The owner picks the figures." }
  - { name: "Find the one true source", text: "For each figure, name the system that holds it: the payment provider for money, the email tool for subscribers, the web analytics for visits. Don’t mix two systems for one figure.", check: "Compare the figure with the system’s own screen before you trust it." }
  - { name: "Collect it on a schedule", text: "A job runs every Monday and reads each source. If a source can’t be reached, the report carries on without it.", check: "The report says when it ran and which period it covers." }
  - { name: "Label what is missing", text: "When a figure isn’t there, the report should say so, and why. Ours is built to do that when a source can’t be read, so a gap doesn’t look like a zero.", check: "Look for “unavailable” before you look at the numbers." }
  - { name: "Keep money types apart", text: "Put money received, money expected and money hoped for on separate lines. Never add monthly income to one-off sales.", check: "Tie the money lines back to bank or payment records every month." }
  - { name: "End with a short to-do list", text: "Finish with things to act on. Ours comes as a second list: pages whose facts are due another check, and sources that no longer load.", check: "A person decides what to do. The report only points." }
limits:
  - "A report is only as good as the systems it reads. If nobody records a lost sale, no report will show it."
  - "It can show that something changed, but not why. That still takes a person who knows the business."
  - "Small numbers jump around. With a handful of sales a week, compare months and not weeks."
  - "A summary written by AI can state a wrong figure with confidence. We print figures straight from the source and don’t ask a language model to work them out."
tools: [make, n8n]
faq:
  - { q: "Can I do this without a developer?", a: "Often, yes. Tools such as Make and n8n can read from common business apps on a schedule and send you an email or fill in a spreadsheet. Start with one figure from one app, and check it by hand for a month." }
  - { q: "Should AI write the commentary?", a: "Only as a draft beside the real figures, never instead of them. If the comment and the table disagree, believe the table." }
  - { q: "How often should the report run?", a: "As often as you make the decision it supports. For most small businesses that is weekly for enquiries and cash, and monthly for everything else." }
status: published
publishDate: 2026-12-26
lastVerified: 2026-12-26
factCheck: { verdict: PASS, checkedBy: "a separate AI fact-check pass (Claude Code) against this site’s code and the linked sources", checkedDate: 2026-12-26 }
sources:
  - { title: "Google Search Console API: Search Analytics query", url: "https://developers.google.com/webmaster-tools/v1/searchanalytics/query", accessed: 2026-12-26, type: primary }
  - { title: "GitHub Docs: Events that trigger workflows (schedule)", url: "https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows", accessed: 2026-12-26, type: primary }
  - { title: "AI Founder Files: Sponsorship page, with live audience figures", url: "https://aifounderfiles.com/sponsor/", accessed: 2026-12-26, type: company }
---

Most small businesses already have a weekly report. It is a person with five browser tabs open, copying figures into a spreadsheet. The copying is easy to automate. The harder part is ending up with a report you believe.

Ours runs without anyone touching it, so we had to decide early what it should do when it doesn’t know something.

## Missing is not zero

This is the rule that matters most. If your report can’t reach the payment system and prints £0, you will make a decision based on a fault.

Our own report has a real example. Search figures from Google need a permission that hasn’t been set up yet. So that section says there is no data yet. It doesn’t show zero clicks.

The same rule applies to figures that are incomplete by design. Google says its Search Console data feed [doesn’t guarantee every row, only the top ones](https://developers.google.com/webmaster-tools/v1/searchanalytics/query). Adding those rows up gives a total that is too low, and a good report says so.

We follow the rule in public too. When our audience was too small for a figure to mean much, we put “early-stage publication” on our [sponsorship page](https://aifounderfiles.com/sponsor/), where a number would have gone.

## Check that the report itself ran

A report that quietly stops is worse than none, because you assume no news is good news. Scheduled jobs [can be delayed or even dropped](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) at busy times on GitHub, the service we use, and other schedulers fail in their own ways.

Two habits help. Put the date and the period at the top of every report. And have a failed job tell someone, so you aren’t relying on noticing an email that never came.

## Start with one figure

Pick the number you look up most often. Automate only that, and keep looking it up by hand for a month. If the two always match, add the next one. If they don’t, you have found the problem while it was still small.
