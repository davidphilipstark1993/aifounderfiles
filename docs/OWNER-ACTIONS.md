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

After applying, run `getAdvisors` (security) and confirm RLS is on for the new tables.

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
