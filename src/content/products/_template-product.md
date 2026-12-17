---
# One of our own digital products. Ships as draft. "coming-soon" shows the page with no buy button;
# "on-sale" needs a checkout account (docs/OWNER-ACTIONS.md), a checkoutUrl, a numeric price and a
# deliveryFile in the private "products" storage bucket (CI enforces all three).
title: "[Product name]"
summary: "[One or two sentences: what it is and who it's for. No invented results or testimonials.]"
deliverables:
  - "[What the buyer gets, e.g. a 40-page PDF guide]"
format: "[PDF / Notion template / spreadsheet]"
priceDisplay: "[£19]"
# price: 19
# currency: GBP
checkoutProvider: none          # stripe-payment-link, lemonsqueezy or gumroad once set up
# checkoutUrl: https://…
# deliveryFile: product-slug/file.pdf
status: draft                   # coming-soon, on-sale
refundPolicy: "[e.g. Full refund within 14 days, no questions asked.]"
sources: []
---

[Longer description. Every claim about results must be sourced; no invented figures or reviews.]
