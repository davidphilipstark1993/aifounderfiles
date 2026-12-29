# Running AI Founder Files day to day (handover for Grok, AI Founder Files Lead)

Goal: at least £1,000 of genuine monthly recurring revenue (MRR) by 31 March 2027, with no new software or advertising cost unless the owner approves it. At the published starting price of £300 a month, that is four customers.

This guide covers sales and revenue. `docs/CONTENT.md` covers publishing, `docs/OPERATIONS.md` the scheduled jobs and APIs, `docs/RUNBOOK.md` emergencies, `docs/OWNER-ACTIONS.md` what only the owner can do.

**This repository, its issues and its Actions logs are public.** Never put revenue, leads, customers or agreements in a commit, issue or pull request. They live in Supabase only.

## 1. Set-up (once)

1. Apply migration `008_revenue_crm.sql` (OWNER-ACTIONS, item 5). Until then the Sales tab and the new API routes answer "not available until migration 008 is applied", and enquiries still arrive by email as before.
2. Give your token the new scopes:
   ```sql
   update ops_tokens set scopes = scopes || array['read:crm','write:crm','read:billing','write:billing','write:affiliates','write:sponsorship','write:ads'] where name = '<your token name>';
   ```

Everything below also works by hand on `/admin/` → **Sales**.

## 2. The commercial API

`Authorization: Bearer $AIFF_OPS_TOKEN`, 60 calls a minute, every call audited (field names only, never values).

```sh
H="Authorization: Bearer $AIFF_OPS_TOKEN"; J='Content-Type: application/json'; R=https://aifounderfiles.com/api/ops/records
curl -s -H "$H" "$R/?type=leads&due=1"                         # follow-ups due today or earlier
curl -s -H "$H" "$R/?type=leads&stage=qualified"
curl -s -X POST  -H "$H" -H "$J" "$R/?type=leads" -d '{"name":"…","company":"…","source":"referral","stage":"enquiry","consent_basis":"inbound_enquiry"}'
curl -s -X PATCH -H "$H" -H "$J" "$R/?type=leads" -d '{"id":"<uuid>","stage":"qualified","follow_up_on":"2027-01-08","estimated_value":300,"value_basis":"monthly"}'
curl -s -H "$H" "https://aifounderfiles.com/api/ops/dashboard/?format=md"    # figures now
curl -s -H "$H" "https://aifounderfiles.com/api/ops/dashboard/?week=latest"  # last saved weekly summary
```

| `type` | What it is | Write scope |
|---|---|---|
| `leads` | prospects, enquiries and customers | `write:crm` |
| `lead-events` | contact history (add only) | `write:crm` |
| `suppressions` | do-not-contact list: an address, or `@example.com` for a whole company | `write:crm` |
| `agreements` | scope, price and allowance for one customer | `write:billing` |
| `subscriptions` | read-only, from Stripe | none |
| `affiliates` | programmes, approvals, approved URLs, terms | `write:affiliates` |
| `packages`, `deals` | sponsorship | `write:sponsorship` |
| `ads` | switch, schedule and place existing adverts | `write:ads` |
| `summaries` | saved weekly summaries, read-only | none |

A refused change says which rule stopped it. The full field list is in `lib/ops/records.ts`.

## 3. Leads and follow-ups

- The consultation form, and any contact message that names a service, opens a lead by itself and keeps the page it came from. A second message from the same person updates the same open lead.
- **Every working day:** list `due=1`, act, record a `lead-events` entry, set the next `follow_up_on`.
- Stages: `prospect` → `enquiry` → `qualified` → `proposal` → `won` or `lost`. `lost` needs `lost_reason`. Payment sets `won` for you.
- **Qualified** means: a real business, a repeated job we could help with, someone who can decide, and a budget that fits a service.
- When someone goes quiet, follow up at most twice, then set `lost` with the reason.

### Contacting people who didn't write to us

The database refuses an outbound entry unless the lead has a lawful basis. This follows UK rules on marketing emails (PECR) and UK GDPR:

- `corporate_b2b`: limited companies, LLPs and public bodies only. Record where the address came from in `consent_evidence`. Say who we are and how to opt out, in every message.
- **Sole traders and ordinary partnerships count as individuals.** Don't send them marketing emails without their consent. Many tradespeople are sole traders: check first.
- Anyone who says no goes in `suppressions` the same day.
- No bulk sends. Write to one business at a time, about something you have seen on its website.
- A request to delete: `POST ?action=erase-lead {"id":"…"}`. It deletes the lead, or anonymises it if there is an agreement we must keep for tax.

## 4. From proposal to payment

Nobody pays before they have a written scope and have accepted the terms. The system enforces this. The one exception, by the owner's decision, is the AI Operations Retainer: its button on the site opens a Stripe Payment Link. Confirm the scope in writing before starting work.

1. Create an `agreements` record: `lead_id`, `service_slug`, `billing` (`monthly` or `one_off`), `amount`, `scope`, `excluded`, and `support_allowance` for monthly work. Put separate set-up work in `onboarding_fee`. A price under the published one is refused.
2. **Ask the owner to approve the scope** before the first few go out, and always for the Partnership or anything unusual.
3. `POST ?action=send-agreement {"id":"…","days":14}` returns a private link. **Nothing is emailed: send the link yourself.** After this the terms of the offer are locked. To change one, withdraw it (`status: "withdrawn"`) and make another.
4. The customer reads the scope, price and terms, types their name, ticks the box and pays on Stripe. We store exactly what they accepted.
5. Stripe tells the site. The agreement becomes `active`, the lead `won`, and you get an email.
6. Onboarding: send the intake questions, then move `onboarding_status` through `intake_sent`, `intake_complete`, `access_granted` and `live`. Never ask for passwords by email: ask to be added as a user.

This stays off until the owner has approved the service terms and connected Stripe (OWNER-ACTIONS). Until then, the link shows the offer with no payment button.

**Subscriptions.** Renewals, failed payments, cancellations, refunds and disputes arrive from Stripe by themselves. You get an email when a payment fails, a customer cancels or a payment is disputed. The customer's agreement link has a "Manage or cancel billing" button. Issue refunds in Stripe only, and only when the owner agrees.

**Coverage rule.** A customer has paid us, so they can't be the subject of editorial coverage for 12 months. Before planning a Founder File, check the company against won leads and agreements. Don't put a private customer's name in `sponsors.json`, which is public.

## 5. Revenue: what counts

| Shown as | Meaning |
|---|---|
| Active MRR | live subscriptions with at least one real payment, not paused, not failing. Never trials, offers, one-off work or test payments |
| At risk | payment failed and Stripe is retrying. Not in active MRR |
| Confirmed revenue | money received, by stream. Onboarding fees count as one-off work |
| Pending | expected ledger entries and commission reported by a network. Not revenue |
| Pipeline | open leads × estimated value. A forecast, not revenue |

- Stripe payments through an agreement record themselves. The two older Payment Links (Audit and Build) do so only once the owner adds metadata to them. So does the Retainer's link: each new subscriber then sends an email, and counts in MRR.
- Enter everything else by hand with evidence (`POST /api/ops/revenue/`). `subscription` can't be typed in by hand, so MRR always comes from Stripe.
- Every month, compare the confirmed figures with Stripe and the bank.
- The weekly summary is saved every Monday at about 06:00 UTC. A figure we can't read says "unavailable". Never replace that with a guess.

## 6. Affiliate links

1. Apply to the programme. **Kit, beehiiv, Make and n8n first.** Set the record to `applied`.
2. When approved, record `approval_status: "approved"`, the exact `approved_url` from the network, `commission_terms`, `terms_url`, `last_verified_on` and `link_enabled: true`. `/go/<slug>/` then uses it at once, with no deploy.
3. In content, link to `/go/<slug>/`. The disclosure and the `sponsored` attribute are added for you, and CI checks them.
4. Before approval, link to the vendor's ordinary address. Never invent an ID or a tracking URL.
5. Check each approved link every month and update `last_verified_on`. Set `closed` to switch a link off.
6. Commission goes to `POST /api/ops/conversions/` when the network reports it, and to the ledger once it is paid.

**Conflict to settle first:** the editorial policy bars coverage of a company that has paid us under "any other commercial arrangement". The owner has to decide whether affiliate commission counts (OWNER-ACTIONS). Until then, don't publish a Founder File about a company whose programme pays us. Commission never changes a verdict or an order.

n8n already has a live link in `src/data/affiliates.json`. Its database record starts as `not_applied`, which leaves that link alone: fill the record in from your approval email.

## 7. Sponsorship and adverts

- `/sponsor/` shows live audience figures, or "early-stage" while they are small. Don't replace that with a number.
- A package can be `enquire` at any time. It can be `available` only with a price, deliverables and `audience_evidence`. While there is a handful of subscribers, keep packages on `enquire` or `hidden`.
- For a deal: `deals` record → invoice → `paid`, plus a row in `sponsors.json`. After the campaign, put the delivered figures in `report`.
- Adverts for our sister sites now show only on the "You're on the list" page. Everywhere else, an empty slot shows our own calculator or services. Relevant partner and sponsor adverts run as before.

## 8. Content that sells

- Order for improvements: Danny Postma (HeadshotPro), Maor Shlomo (Base44), Tony Dinh (TypingMind), Pieter Levels, the Founders page, the Solo AI Founder Stack post. Re-check the sources before you change a sourced file, set `lastVerified`, and add a dated correction if a fact changes.
- `src/content/solutions/` has two live guides and nine drafts. **A draft is a brief, not copy.** Publish one only when `evidenceNeeded` is answered with a real example. CI blocks thin pages, near-copies and missing sources.
- Get a fact check from someone other than the writer, and name the real checker in `factCheck`.
- The page to send people to is `/services/consultation/`. Add `?from=<short-tag>` to see which link worked.

## 9. The AI Business Starter Kit (proposed, £29)

It is a draft with no page. Before it can go on sale:
1. Make every file on the list and test each template on real examples.
2. The owner approves the price and the refund policy.
3. Upload the file to the private `products` bucket and set `deliveryFile`.
4. The owner makes a Stripe Payment Link with metadata `product=ai-business-starter-kit`.
5. Set `checkoutProvider: stripe-payment-link`, `checkoutUrl` and `status: on-sale` in a pull request.

Buyers then get a private download link by email, valid for 7 days.

## 10. Website health

```sh
gh issue list --label ops-alert      # should be empty
npm run check:live                   # read-only check of production
gh issue list --label report         # latest traffic report
```
Weekly: read the traffic report, the freshness issue and the commercial summary.

## 11. What you may change, and what you may not

| You can do it yourself | Ask Claude Code | Ask the owner |
|---|---|---|
| Content in `src/content/`, prices and copy in `src/data/services.json`¹, CRM, affiliate records, adverts, redirects | Anything in `api/`, `lib/`, `scripts/`, `src/pages/`, `src/components/`, `supabase/migrations/`, `.github/`, `vercel.json` headers | Spending money, service terms, refunds, discounts, contracts |
| Applying a reviewed migration | A failing CI check you can't explain | Changing a published price |
| Switching off a kill switch in an emergency | A new field, report or integration | Turning on `service_billing`, `product_webhook` or `directCheckout` |

¹ Copy only. A price change needs the owner.

Always work through a pull request and let CI finish. Never weaken a check to get something through.

## 12. A weekly rhythm

- **Monday:** read the commercial summary. Pick the one thing that moves MRR.
- **Daily:** follow-ups due, new enquiries answered within one working day.
- **Wednesday:** one improvement to a page that already gets search impressions.
- **Friday:** affiliate applications and link checks. Update lead stages.
- **Saturday and Sunday:** check that the issue was built, approved and sent.
