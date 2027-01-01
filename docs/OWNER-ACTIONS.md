# One-time actions outside the code

Everything here is free (£0). Each item says why it is needed, exactly what to do, and what stays off until it is done. Items are added by each transformation phase and ticked off here when done.

## For AI Founder Files Lead to apply via Supabase MCP

Apply in order with `applyMigration` (or `executeSql`) on project `rmheearjtbclgsymtfoh`. Each file is idempotent (safe to run twice) and has an undo script in `supabase/migrations/down/`.

1. **`supabase/migrations/004_ops_core.sql`** (Phase 1)
   - **Why:** the daily keep-alive records its heartbeat in `ops_state`; `flags` holds the kill switches; `/api/csp-report/` counts CSP violations in `csp_reports_daily`.
   - **Until applied:** the keep-alive still runs (it reads `newsletter_issues`), CSP reports are dropped quietly, and kill switches are not available.
   - **Check:** `select key, enabled from flags;` returns 4 rows.

2. **`supabase/migrations/005_measurement.sql`** (Phase 3)
   - **Why:** `gsc_daily`, `gsc_import_rows` and the `gsc_opportunities` view (Search Console); `analytics_daily` and `record_analytics_event()` (cookieless counts from `/api/collect/`); `rate_limits` and `hit_rate_limit()`; `affiliate_clicks_daily`, `affiliate_conversions`; the revenue ledger `revenue_entries`, `cost_entries`, `fx_rates` and the `v_monthly_pnl` view.
   - **Until applied:** `/api/collect/` accepts beacons but stores nothing; rate limits allow everything; the weekly report says "table not created yet" for each section; the GSC fetch fails (an `ops-alert` issue `gsc-fetch` opens once the Google secret exists).
   - **Check:** `select count(*) from analytics_daily;` grows after a few page views; `select * from v_monthly_pnl;` runs (empty).
   - All of this is tested in CI against an in-memory Postgres (`tests/migrations.test.ts`).

3. **`supabase/migrations/006_subscribers_monetisation.sql`** (Phase 5). Needs 004 and 005 first.
   - **Why:**
     - **Double opt-in:** new `pending`/`complained` statuses, a hashed confirm token, `confirmed_at`, `prefs` (weekly, digest, offers) and `apply_suppressions()` for the daily SendGrid sync. It seeds the flag `double_opt_in` = on.
     - **Monetisation:** `lead_magnets`, `orders` (a paid order writes one revenue entry), `enquiries`, `sponsors`, `sponsorship_deals` (a won deal writes an expected revenue entry and keeps it in step), and `public_metrics()` for /sponsor/.
     - **Imports:** a unique index so re-importing an affiliate report updates rows instead of duplicating them.
   - **What it changes for existing subscribers:** nothing they can see. Everyone `active` stays active and gets `confirmed_at` = their original consent time. Only new signups must confirm.
   - **Until applied:**
     - Signup stays single opt-in (exactly as before) and `/preferences/` says preferences aren't available yet.
     - The suppression sync skips with a notice.
     - The contact form can't save: it answers "please email us instead".
     - /sponsor/ says "ask us for current figures".
   - **Check:**
     - `select key, enabled from flags where key in ('double_opt_in','sponsor_metrics');` returns both as on.
     - `select count(*) from newsletter_subscribers where status = 'active' and confirmed_at is null;` returns 0.
     - Then subscribe a test address on the live site: you should get a "Confirm your subscription" email, not the welcome email.

4. **`supabase/migrations/007_ops_api.sql`** (Phase 6). Needs 004–006 first.
   - **Why:** `ops_tokens` (hashed Ops API tokens with scopes), `ops_audit_log` (every ops call and admin action), `admin_login_failures` with `admin_login_blocked()`/`record_admin_login_failure()` (5 failed sign-ins per 15 minutes), and `ops_snapshot()` (aggregates for /api/ops/metrics and the admin Overview).
   - **Until applied:** the Ops API answers 401 to every token; admin sign-in works as before (800 ms delay, no lockout); the Overview tab says the snapshot is unavailable; admin actions are not audited.
   - **Check:** `select ops_snapshot();` returns JSON. Then create your first token (docs/OPERATIONS.md → Ops API) and `curl -s -H "Authorization: Bearer $AIFF_OPS_TOKEN" https://aifounderfiles.com/api/ops/metrics/` returns `"ok":true`.

5. **`supabase/migrations/008_revenue_crm.sql`** (Revenue). Needs 004–007 first. Take a backup or a Supabase snapshot before you run it.
   - **Why:** leads and contact history, the do-not-contact list, service agreements, Stripe subscriptions and MRR history, affiliate programme records, sponsor packages, the commercial dashboard and weekly summaries. It adds refunds and a service stream to the ledger, and new Ops API scopes.
   - **What it changes for existing data:** nothing is deleted or rewritten. Subscribers, issues and adverts are not touched. The `service_billing` flag starts off.
   - **Until applied:** enquiries still arrive by email and in Enquiries, but open no lead. The Sales tab, `/api/ops/records/` and `/api/ops/dashboard/` say the migration is missing. The commercial summary is skipped.
   - **Check:** `select commercial_dashboard();` returns JSON with `mrr.active` = 0, and `select slug, approval_status from affiliate_programmes;` returns 4 rows.
   - **Undo:** `supabase/migrations/down/008_revenue_crm.sql`. It refuses to run once there are live subscriptions or new-stream ledger entries.

6. **`supabase/migrations/009_payment_link_subscriptions.sql`** (Revenue). Needs 008 first.
   - **Why:** the Retainer button opened a Stripe Payment Link until 1 January 2027, and the link may still work, so those subscriptions have no agreement. This lets the webhook record them.
   - **Until applied:** a Retainer sale makes the webhook answer an error. Stripe keeps retrying for about three days, then stops.
   - **Check:** `select service_slug from subscriptions limit 1;` runs without an error.

After applying, run `getAdvisors` (security) and confirm RLS is on for the new tables.

### Lead decisions (no code needed)

- **Does affiliate commission count as "paid us" for the 12-month eligibility rule?**
  - **The question:** the editorial policy says a company that has paid us under "any other commercial arrangement" isn't eligible for coverage, and affiliate commission is money from the company. Decide how this applies before the first affiliate link goes live, and add a sentence to the policy.
  - **How the code behaves:** the eligibility check in CI only looks at `src/data/sponsors.json`. To treat a company whose affiliate programme pays us as a sponsor, add it there.
- **Unconfirmed signups and enquiries:** the privacy policy says unconfirmed addresses are kept until the person confirms or asks for deletion, and enquiries for as long as needed. If you want a fixed retention period (for example 30 days for unconfirmed signups), say so and it will be added as a monthly job with the policy updated to match.
- **Automatic newsletter approval needs a PASS verdict.** Saturday's build approves an issue only when the file has `factCheck.verdict: PASS`. The six live items are grandfathered without one, so if Saturday picks one of them it builds a **draft** and raises an alert: review it on /admin/ and approve by hand, or (better) schedule new files with a recorded PASS verdict.
- **Products:** every product ships as `status: draft`. Writing a product, its price and refund policy is an editorial and commercial decision (see `docs/CONTENT.md`).

## For David (owner)

### To start charging for services (in this order)

Nothing can be charged through the new system until all of these are done.

- **A. Approve the service terms.** `src/data/service-terms.json` is a draft. Each `[OWNER: …]` note is a decision only you can make: the legal name and address, failed payments, notice, refunds, whether consumers can buy, data processing, and liability. Take advice on liability and data processing if you are unsure. Then set `status` to `approved` with your name and the date. The payment button stays hidden while any `[…]` is left.
- **B. Stripe key.** Stripe > Developers > API keys > **Create restricted key**. Write: Checkout Sessions, Customer portal. Read: Subscriptions, Invoices, Payment Intents, Charges. Add it in Vercel (Production) as `STRIPE_SECRET_KEY`. Use a restricted key (`rk_live_…`), never the full secret key.
- **C. Stripe webhook.** Stripe > Developers > Webhooks > Add endpoint `https://aifounderfiles.com/api/stripe-webhook/`, API version `2026-09-30.endive`, with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `.funds_withdrawn`, `.funds_reinstated`, `radar.early_fraud_warning.created`. Add the signing secret in Vercel as `STRIPE_WEBHOOK_SECRET`, then redeploy.
- **D. Stripe customer portal.** Stripe > Settings > Billing > Customer portal: allow cancelling, card updates and invoices. Match the cancellation setting to your terms.
- **E. The two existing Payment Links** (Audit £249, Build £1,250) still work for anyone who has the address, and they show no scope or terms. Either switch them off in Stripe, or keep them for customers who have agreed a scope, and add metadata `service` = `ai-operations-audit` or `ai-workflow-build` so that payments are recorded.
- **E2. The Retainer Payment Link** is no longer on the site (1 January 2027): turn it off in Stripe, or send it only to Build customers. If you keep it: Stripe > Payment Links > the £300 monthly link > add metadata `service` = `ai-operations-retainer`. Without it the site ignores the sale, because the Stripe account may be shared. For a sale made before the tag, add the same metadata to the subscription itself in Stripe. Recording needs migrations 008 and 009, B and C. It doesn't need A or F.
- **F. Turn it on:** `update flags set enabled = true, updated_at = now() where key = 'service_billing';`. Make the first sale with someone you know, and check it on /admin/ > Sales.

### Decisions

- **Does affiliate commission count as "paid us" for the 12-month coverage rule?** It affects n8n now, and Kit, beehiiv and Make later.
- **Registration with the ICO:** the site now keeps business contact records. If AI Founder Files isn't registered, use the ICO's free fee self-assessment to check whether it has to be. The fee, if any, would be a new cost.

### Other one-time actions

1. **Supabase: keep the project restored.** Done 17 Dec 2026. Daily Ops now queries it twice a day, so it should not pause again. If an `ops-alert` issue titled "Supabase paused" appears, restore it the same day: the restore window for a paused free project is limited.
2. **DMARC record (DNS, Namecheap).**
   - **Why:** aifounderfiles.com has SPF and SendGrid domain authentication but no DMARC record, which hurts deliverability and lets others spoof the domain.
   - **Steps:** Namecheap > Domain List > aifounderfiles.com > Advanced DNS > Add new record: Type `TXT`, Host `_dmarc`, Value `v=DMARC1; p=none; rua=mailto:info@aifounderfiles.com`. After a few weeks of clean reports, consider `p=quarantine`.
   - **Until done:** nothing breaks; email is a little more likely to land in spam.
3. **Search Console API access (free, one-time).**
   - **Why:** lets `scripts/gsc/fetch.mjs` pull clicks, impressions and positions per page and query every day into `gsc_daily`, which feeds the weekly report and the `gsc_opportunities` view; and lets the sitemap be resubmitted automatically after new pages go live.
   - **Steps:**
     1. https://console.cloud.google.com/ → create a project (for example "aiff-ops"). No billing account is needed.
     2. APIs & Services → Library → enable **Google Search Console API**.
     3. IAM & Admin → Service Accounts → Create (for example `aiff-gsc`). No roles needed. Open it → Keys → Add key → JSON. A file downloads.
     4. https://search.google.com/search-console → property `aifounderfiles.com` (Domain) → Settings → Users and permissions → Add user → the service account's email → **Owner** (Owner is needed to submit sitemaps; "Full" is enough for data only).
     5. GitHub → repo → Settings → Secrets and variables → Actions → New repository secret → name `GOOGLE_SERVICE_ACCOUNT_JSON`, value: the whole JSON file. Then delete the downloaded file.
   - **Status, 21 December 2026:** not done. The secret is not in the repo, so every daily-ops run logs "GSC fetch skipped" and `gsc_daily`, `gsc_opportunities` and `ops_snapshot().gsc_28d` are empty. Nothing else is missing: the workflow already passes the secret to the script.
   - **Then check:** `gh workflow run daily-ops.yml`; the log should say "GSC: N rows upserted".
   - **What stays off until done:** the GSC fetch and sitemap submit skip with a notice. Fallback without it: export Performance → Queries/Pages/Dates CSVs from Search Console and run `node scripts/gsc/import-csv.mjs --from … --to … Queries.csv Pages.csv Dates.csv` locally (never commit the CSVs).
4. **Optional: `IP_HASH_SALT` in Vercel.** The rate limiters already work without it (the salt is derived from the service-role key). Set it only if you want a salt you can rotate on its own: Vercel → aifounderfiles → Settings → Environment Variables → `IP_HASH_SALT` = any long random string, Production.
5. **Affiliate programmes (free to join).**
   - **Why:** `/go/<slug>/` links are built and counted, but the registry `src/data/affiliates.json` ships empty, so no affiliate link is live.
   - **Steps:**
     1. Join each programme yourself; the network has to approve the site.
     2. For each approved programme, add an entry to `src/data/affiliates.json` (fields in `lib/affiliates/registry.ts`, checked by CI) and set `affiliate:` on the tool's page, or use `<AffiliateLink slug="…">` in content.
     3. Each month, copy figures from the network's own report: `node scripts/affiliates/import-conversions.mjs report.csv --programme "Name"` (never commit the CSV).
   - **Kill switch:** the `affiliate_redirects` flag. Off = every link behaves as paused.
6. **Checkout account for our own products (no monthly fee).**
   - **Why:** `/api/product-webhook/` (Stripe `checkout.session.completed` or Lemon Squeezy `order_created`, signature-verified) records the order and emails a 7-day download link. It is off until this is done.
   - **Steps:**
     1. Open a Stripe or Lemon Squeezy account (fees per sale, no monthly fee). Create a payment link per product, with the product slug in metadata `product` (Stripe) or custom data `product` (Lemon Squeezy).
     2. Point the provider's webhook at `https://aifounderfiles.com/api/product-webhook/`.
     3. In Vercel, add `PRODUCT_PROVIDER` (`stripe` or `lemonsqueezy`) and the signing secret (`STRIPE_WEBHOOK_SECRET` or `LEMONSQUEEZY_WEBHOOK_SECRET`).
     4. In Supabase Storage, create a **private** bucket `products` and upload the files.
     5. Turn on the flag: `update flags set enabled = true where key = 'product_webhook';`
   - **Until done:** product pages (none yet) can only be "coming soon".
7. **Lead magnets (optional).** Create a **private** Supabase Storage bucket `lead-magnets`, upload the PDF, and add a row to `lead_magnets` with `status = 'live'`. A signup form with `source="magnet:<slug>"` then sends confirmed subscribers a 7-day download link in the welcome email. None are live.
8. **SendGrid event webhook: leave the existing one alone.** The account's event webhook points at softplaynearme.co.uk. AIFF doesn't need it: a daily job reads bounces, spam reports, invalid addresses and the unsubscribe group instead. SendGrid accounts can have more than one event webhook. Adding a second one for AIFF is free and optional, and would make bounces show up within minutes rather than a day. If you want it, ask and the endpoint will be extended. If the job reports "no read access", give the API key read access to Suppressions in SendGrid → Settings → API Keys.
9. **Optional: `LINK_SIGNING_SECRET` in Vercel.** It signs preference, download and order links. Without it a secret is derived from the service-role key. Setting your own means rotating the service key won't break links already in people's inboxes.
10. **Backup encryption key (free, five minutes). Backups do not run until this is done.**
    - On your own computer: `brew install age`, then `age-keygen -o ~/aiff-backup-key.txt`. It prints `Public key: age1...`.
    - Keep `~/aiff-backup-key.txt` **offline** (password manager plus a printed or USB copy). Without it no backup can ever be opened; never put it in GitHub, Vercel or Supabase.
    - Give GitHub only the public key: `gh secret set BACKUP_AGE_RECIPIENT --body 'age1...'` (the Lead can do this step for you).
    - Then `gh workflow run weekly-backup.yml` and check that the run uploads an `aiff-backup` artifact. Until then, the daily run raises the `backup-no-key` alert and exports nothing.
11. **Optional: `ADMIN_SESSION_DAYS` in Vercel** (1–30; default 7) if you want admin sign-ins to last a different time.
12. **Optional: `VERCEL_DEPLOY_HOOK_URL` in Vercel env** (as well as the GitHub secret) to let `POST /api/ops/deploy/` trigger deploys. Without it, deploys go through `gh workflow run daily-rebuild.yml`.
13. **Done for you (17 Dec 2026):** GitHub secret scanning, push protection and Dependabot security updates are switched on for the repo (free for public repos).
