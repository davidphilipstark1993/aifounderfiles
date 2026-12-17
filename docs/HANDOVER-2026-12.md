# Handover: AI Founder Files transformation, December 2026

Scope: the master prompt's 25 workstreams, in phases 0–7. One branch and PR per phase; every PR merged with the `ci` check green and then verified on production. No money was spent, no editorial content was published, unpublished or rewritten (only mechanical schema migrations), and no draft flags were flipped.

Read next: `docs/OWNER-ACTIONS.md` (one-time steps, all £0), `docs/OPERATIONS.md` (day to day), `docs/RUNBOOK.md` (incidents, rollback, restore), `docs/CONTENT.md` (publishing).

## What was built, by phase

| Phase | PR | What |
|---|---|---|
| 1 Stabilise | #3 | Security headers (CSP Report-Only), `/api/ops/health/`, CSP report endpoint, migration 004 (`ops_state`, `flags` kill switches), Supabase keep-alive, retried Supabase/SendGrid calls, once-per-ISO-week send with three Sunday slots, `ops-alert` issues + email, terms and contact pages |
| 2 Quality gate | #4 | `ci.yml`: astro check, tests, build, SEO, JSON-LD, links, orphans, editorial gate, affiliate disclosure, sponsor eligibility, page-weight budget, `npm audit`, gitleaks. Branch protection requires `ci` |
| 3 Measurement | #10 | Consent banner (GA loads only after Accept), cookieless first-party counts (`/api/collect/`), Search Console fetch/import, weekly report issue, freshness issue, migration 005 (analytics, GSC, rate limits, affiliate clicks/conversions, revenue/cost ledger, FX, `v_monthly_pnl`) |
| 4a Publishing | #11 | `status`/`scheduled`/`earlyRead` with Europe/London midnight go-live, change-only daily rebuilds (`/public-set.json` hash), split sitemaps, IndexNow, RSS feeds, `llms.txt`, `new-content` scaffolder |
| 4b Entities | #12 | Founders, companies, tools, ideas and comparisons collections; hub/category/profile pages under an anti-thin rule (hidden until substantial); in-body auto-links; seeded entity **drafts** |
| 5 Monetisation | #13, #14 | Affiliate registry and `/go/` redirects (counted, kill switch, never open), disclosures; double opt-in, preferences, suppression sync; products and checkout webhooks (off); `/sponsor/` media kit with honest public metrics; enquiry forms; migration 006 |
| 6 Operator | #16, #17, #20 | Ops API with hashed scoped tokens and audit log; admin tabs (Overview, Enquiries, Revenue, Affiliates, Content); admin login lockout, CSRF origin check, session length; encrypted daily backups, restore and drill; monthly report; Saturday newsletter build (auto-approves only on a PASS fact-check); migration 007; repo secret scanning and push protection on |
| 7 Verify | this PR | `scripts/checks/live.mjs` (`npm run check:live`), CSP fixed for admin uploads/previews, this handover |

## What was reused, not rebuilt

The Astro site and layouts; `/admin/` (password auth, Newsletters, Subscribers, Advertisements tabs: extended with new tabs and hardening); `scripts/newsletter/weekly-send.ts` and `lib/newsletter/*` (send, templates, SendGrid, link check, retry); `scripts/issue-pdf/make-pdf.py`; the ads system; Supabase project and tables from migrations 001–003; the existing subscribers CSV export.

## Inventory (names only)

**Supabase tables** (all RLS on, service role only; a test checks every table):
- 001–003 (existing): `newsletter_subscribers`, `newsletter_sends`, `newsletter_issues`, `advertisements`, `advertisement_stats`
- 004: `ops_state`, `flags`, `csp_reports_daily`
- 005: `gsc_daily`, `gsc_import_rows`, `analytics_daily`, `rate_limits`, `affiliate_clicks_daily`, `affiliate_conversions`, `revenue_entries`, `cost_entries`, `fx_rates`; views `v_monthly_pnl`, `gsc_opportunities`
- 006: `lead_magnets`, `orders`, `enquiries`, `sponsors`, `sponsorship_deals`
- 007: `ops_tokens`, `ops_audit_log`, `admin_login_failures`

**Functions:** `hit_rate_limit`, `record_analytics_event`, `record_affiliate_click`, `apply_suppressions`, `public_metrics`, `admin_login_blocked`, `record_admin_login_failure`, `ops_snapshot`.

**Endpoints:** `/api/ops/health`, `/api/ops/metrics`, `/api/ops/enquiries`, `/api/ops/revenue`, `/api/ops/conversions`, `/api/ops/newsletter`, `/api/ops/deploy`, `/api/csp-report`, `/api/collect`, `/go/<slug>/` (→ `/api/go`), `/api/subscribe`, `/api/confirm`, `/api/preferences`, `/api/download`, `/api/enquiry`, `/api/public-metrics`, `/api/product-webhook`, `/api/product-download`, `/api/admin/{overview,enquiries,revenue,affiliates,content}` (new) plus the existing `/api/admin/{login,issues,subscribers,ads}`. Public: `/public-set.json`, `/files/rss.xml`, `/blog/rss.xml`, `/llms.txt`, `/sitemap-index.xml` (split sitemaps).

**Workflows:** `ci.yml`, `daily-ops.yml`, `daily-rebuild.yml`, `weekly-newsletter-build.yml`, `weekly-newsletter-send.yml`, `weekly-report.yml`, `weekly-backup.yml`, `monthly.yml`, `lockfile.yml`; Dependabot (npm and actions, weekly).

**GitHub secrets/variables:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `SENDGRID_FROM_NAME`, `SENDGRID_UNSUBSCRIBE_GROUP_ID`, `ADMIN_EMAILS`, `VERCEL_DEPLOY_HOOK_URL`, `GOOGLE_SERVICE_ACCOUNT_JSON` (not set yet), `BACKUP_AGE_RECIPIENT` (not set yet).

**Vercel env vars:** existing `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SENDGRID_*`, `ADMIN_PASSWORD`, `ADMIN_EMAILS`, `SITE_URL`; optional new: `IP_HASH_SALT`, `LINK_SIGNING_SECRET`, `ADMIN_SESSION_DAYS`, `VERCEL_DEPLOY_HOOK_URL`, `PRODUCT_PROVIDER`, `STRIPE_WEBHOOK_SECRET` or `LEMONSQUEEZY_WEBHOOK_SECRET`, `SENDGRID_WEBHOOK_VERIFICATION_KEY`. Everything has a safe fallback; nothing new is required for the site to run.

## Test and live-check results (17 Dec 2026)

- **CI:** 81 tests pass (publishing rules, entities and anti-thin, monetisation, tokens and links, ops auth, CSRF, ledger validation, migrations 001–007 in PGlite incl. RLS on every table, backup coverage and drill, newsletter build selection, every workflow file parses, and the real send script's dry-run and test modes against mocked SendGrid/Supabase). `astro check` 0 errors; build and all site checks pass (editorial: 0 problems, 11 warnings for grandfathered items).
- **`npm run check:live`:** 60/60 against production: all core pages 200; the 4 live files and 2 live posts 200; every unpublished file (#005–#012) and entity draft 404; empty hubs (`/tools/`, `/ideas/`, `/compare/`, `/products/`) 404 by design; `/files/` → 308 `/archive/`; `/go/<unknown>/` → 302 home with `no-store` and `noindex`, and five hostile slugs never leave the site; security headers on `/` and `/admin/`; `/api/ops/health/` returns the deployed SHA; `/api/ops/metrics/` without a token → bare 401; JSON-LD parses on the home page, a file and a post.
- **Real browser (Chrome), no stored consent:** banner shown, no request to any Google host and no gtag script; only first-party cookieless `/api/collect/` counts.
- **Admin, live:** cross-origin sign-in refused (403); same-origin wrong password → 401; all admin and ops data routes 401 without auth.
- **Workflows on production:** Daily Ops green (keep-alive OK, health checks OK, GSC skipped until its secret exists); newsletter send `dry-run` green ("No issue is approved", correct today); newsletter build dry run green; Backup ran and **skipped with alert #18** (no key yet, as designed); Daily Rebuild reports "public set unchanged".

## Known limitations

1. **Migrations 004–007 are not applied** (no Supabase MCP in this environment). Until the Lead applies them, the code deliberately degrades: flags fall back to defaults, signup stays single opt-in, contact form says "email us", ops tokens get 401, the admin Overview/Enquiries/Revenue tabs say what's missing, analytics/affiliate counts and CSP reports aren't stored.
2. **CSP is still Report-Only.** Code review found the admin needs Supabase for uploads (`connect-src`), `blob:` image previews and the PDF preview frame; those are now in the policy. Browser tooling couldn't observe violations reliably, so enforcement waits for real reports: apply 004, let `csp_reports_daily` collect for a few days, then rename the header (OPERATIONS → Security headers).
3. **Backups are off** until `BACKUP_AGE_RECIPIENT` is set (OWNER-ACTIONS 10). The monthly drill reports "no backup" until then.
4. **The six live items have no recorded PASS fact-check** (grandfathered in `src/data/editorial-gate.json`; writing PASS verdicts without a real check was refused as fabrication). Consequences: Saturday's build makes drafts, not approved issues, for them; the editorial check warns. New content needs a real PASS.
5. **Nothing is scheduled for Sunday 20 Dec**, and no file published in the last 21 days is unsent: upload and approve an issue on /admin/ as before, or schedule a file.
6. **Monetisation is built but empty:** the affiliate registry is `[]`, no products, no lead magnets, no sponsors. Each needs a Lead or owner decision (OWNER-ACTIONS 5–7 and Lead decisions).
7. **GSC data** needs the Google service account (OWNER-ACTIONS 3). GA4 stays client-side only (consented); there is no GA4 Data API import.
8. **Preview deployments** are behind Vercel SSO, so API changes can only be probed on production after merge. HEAD requests to API functions answer 405.
9. Visitors who had GA cookies from before the consent gate keep them until they expire; no new ones are set without consent.

## Owner and Lead actions

See `docs/OWNER-ACTIONS.md`: migrations 004–007 (Lead, via Supabase MCP), Supabase kept restored, DMARC record, Search Console service account, optional `IP_HASH_SALT` / `LINK_SIGNING_SECRET` / `ADMIN_SESSION_DAYS` / `VERCEL_DEPLOY_HOOK_URL`, affiliate programmes, checkout account, lead magnets, leave the SendGrid event webhook alone, backup key. Branch protection and secret scanning are already on.
