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

After applying, run `getAdvisors` (security) and confirm RLS is on for the new tables.

### Lead decisions (no code needed)

- **Does affiliate commission count as "paid us" for the 12-month eligibility rule?**
  - **The question:** the editorial policy says a company that has paid us under "any other commercial arrangement" isn't eligible for coverage, and affiliate commission is money from the company. Decide how this applies before the first affiliate link goes live, and add a sentence to the policy.
  - **How the code behaves:** the eligibility check in CI only looks at `src/data/sponsors.json`. To treat a company whose affiliate programme pays us as a sponsor, add it there.
- **Unconfirmed signups and enquiries:** the privacy policy says unconfirmed addresses are kept until the person confirms or asks for deletion, and enquiries for as long as needed. If you want a fixed retention period (for example 30 days for unconfirmed signups), say so and it will be added as a monthly job with the policy updated to match.
- **Products:** every product ships as `status: draft`. Writing a product, its price and refund policy is an editorial and commercial decision (see `docs/CONTENT.md`).

## For David (owner)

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
