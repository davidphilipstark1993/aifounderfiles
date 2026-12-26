# Operations guide for AI Founder Files Lead

**Sales, leads, billing and revenue: `docs/GROK-HANDOVER.md`.**

See also `docs/CONTENT.md` (adding, scheduling, updating and retiring content).

How the site runs day to day without development work. The control plane is **Git + GitHub Actions + Supabase**: content, schedules, redirects and config are files in this repo; operational data lives in Supabase tables you can query with the Supabase MCP. This guide grows with each transformation phase.

## Scheduled workflows

| Workflow | Schedule (UTC) | Does | On failure |
|---|---|---|---|
| `daily-ops.yml` | 05:30, 17:30 | Supabase keep-alive, live health checks, TLS expiry, Search Console fetch (once its secret exists), SendGrid suppression sync (counts only) | `ops-alert` issue per problem (closes itself on recovery) + email |
| `daily-rebuild.yml` | 00:10, 06:10, 12:10 | deploys only if the live `/public-set.json` differs from the repo's; then sitemap submit + IndexNow for new URLs | `ops-alert` `daily-rebuild` |
| `weekly-newsletter-build.yml` | Sat 09:00, 15:00 | builds Sunday's issue from the file scheduled for Sunday (else the newest live file not yet sent): PDF, upload, issue row. **Approved only with a `factCheck.verdict: PASS`**; otherwise a draft + `ops-alert` `newsletter-build-draft` | `ops-alert` `newsletter-build-failed` |
| `weekly-newsletter-send.yml` | Sun 08:00, 10:00, 13:00 | sends the oldest approved PDF issue; one issue per ISO week | `ops-alert` issue `weekly-newsletter-send` + email |
| `weekly-report.yml` | Mon 06:00 | weekly performance report (issue labelled `report`), the private commercial summary (`commercial_summaries`, never printed), rolling `freshness` issue (overdue drafts, stale content, broken sources, pre-gate items) + orphan list | `ops-alert` `weekly-report` |
| `weekly-backup.yml` | daily 03:00 | encrypted (age) export of every table + Storage buckets, kept 30 days as a workflow artifact. **Skips and alerts if `BACKUP_AGE_RECIPIENT` is missing** | `ops-alert` `backup-failed` / `backup-no-key` |
| `monthly.yml` | 1st, 07:00 | `monthly-report` issue: P&L, npm audit, outdated packages, ops-token expiry, rollback drill | `ops-alert` `monthly-failed` |
| `ci.yml` | every PR and push to `main` | the quality gate below | the PR shows red |
| `lockfile.yml` | manual | regenerates `package-lock.json` on Linux (artifact) | |

GitHub starts scheduled jobs late, sometimes by hours. That is why the send and the checks have several slots.

### Useful `gh` commands

```sh
npm run check:live                                  # read-only live verification of production (about 1 s)
gh issue list --label ops-alert                     # anything broken right now
gh run list --limit 10                              # recent workflow runs
gh workflow run daily-ops.yml                       # run the checks now
gh workflow run weekly-newsletter-send.yml -f mode=dry-run   # what would Sunday send? (also checks the links are live)
gh workflow run weekly-newsletter-send.yml -f mode=test      # one copy to ADMIN_EMAILS, records nothing
gh workflow run weekly-newsletter-send.yml -f mode=send      # send now (still one issue per week)
gh workflow run weekly-newsletter-send.yml -f mode=send -f resume=true   # finish a send that stopped part-way
gh workflow run weekly-newsletter-build.yml                  # what would Saturday build? (dry run by default)
gh workflow run weekly-newsletter-build.yml -f dry_run=false # build Sunday's issue now
gh workflow run weekly-backup.yml                            # take an encrypted backup now
gh workflow run monthly.yml                                  # monthly report now
gh issue list --label monthly-report --limit 1               # latest monthly report
```

## The weekly newsletter

- Upload and approve the PDF on `/admin/`. **Name the PDF `file-NNN-<slug>.pdf`** (as in `issues/`), so the send can check that `https://aifounderfiles.com/files/<slug>/` is live first. If the page is not live (still a draft), the send is blocked and an alert is raised; the issue stays approved and goes out at the next slot once the page answers 200.
- Only one issue goes out per ISO week (Monday–Sunday, UTC). Later Sunday runs log "already sent this week".
- "Nothing approved" is emailed once, by the 13:00 slot.
- Supabase and SendGrid calls are retried with backoff, but a SendGrid send that reached the server is never retried, so nobody is emailed twice.

## Alerts

`scripts/lib/alert.mjs` opens or updates one GitHub issue per alert key, labelled `ops-alert`, and emails `ADMIN_EMAILS`. Every text is redacted: no email addresses or tokens reach the public repo.

| Key | Meaning | What to do |
|---|---|---|
| `supabase-paused` | Supabase did not answer | `restoreProject("rmheearjtbclgsymtfoh")` via Supabase MCP, then `gh workflow run daily-ops.yml` |
| `supabase-error` | Supabase answered with an error | check `queryLogs` / `getAdvisors` |
| `site-health` | a live URL failed | the issue lists which; a bad deploy → see RUNBOOK rollback |
| `tls-expiry` | certificate under 21 days | Vercel renews automatically; if stuck, owner checks the domain in Vercel |
| `weekly-newsletter-send` | send blocked or failed | the issue says why; fix, then `gh workflow run weekly-newsletter-send.yml -f mode=send` |

## Endpoints

| Route | Auth | Use |
|---|---|---|
| `GET /api/ops/health/` | none | `{ok, version}`: `version` is the deployed commit SHA |
| `POST /api/csp-report/` | none | browsers' CSP violation reports; counts in `csp_reports_daily` |
| `GET /go/<slug>/` | none | affiliate redirect from `src/data/affiliates.json` only (never an open redirect); daily click totals in `affiliate_clicks_daily`; flag `affiliate_redirects` |
| `POST /api/subscribe/` | none | with `double_opt_in` on: saves `pending`, emails a 7-day single-use link; 10 per IP-hash per hour |
| `GET/POST /api/confirm/` | token | GET shows a Confirm button (link scanners can't confirm); POST activates, syncs SendGrid, sends welcome |
| `GET/POST /api/preferences/` | signed link | weekly / digest / offers; all off or "unsubscribe" = unsubscribed + SendGrid group |
| `GET /api/download/` | signed, 7 days | lead-magnet file from the private `lead-magnets` bucket |
| `POST /api/enquiry/` | none | contact and sponsor forms → `enquiries` + email to ADMIN_EMAILS; honeypot, 4 s minimum, 5 per IP-hash per hour; flag `enquiry_form` |
| `GET /api/public-metrics/` | none | active subscribers and 30-day page views for /sponsor/, exact or "early" (thresholds in `lib/ops/public-metrics.ts`); flag `sponsor_metrics` |
| `POST /api/product-webhook/` | provider signature | paid order → `orders` (→ revenue ledger) + 7-day download email; off until `PRODUCT_PROVIDER`, its secret and flag `product_webhook` |
| `POST /api/stripe-webhook/` | Stripe signature | subscriptions, service payments, product orders, refunds, disputes; each event handled once (`stripe_events`). 503 until both Stripe variables are set |
| `GET/POST /api/agreement/` | signed private link | one customer's scope, price and terms; acceptance → Stripe Checkout; billing portal. Payment needs approved terms, Stripe and flag `service_billing` |
| `GET /api/sponsor-packages/` | none | packages shown on /sponsor/ |
| `GET/POST/PATCH /api/ops/records/` | per type: `read:`/`write:` `crm`, `billing`, `affiliates`, `sponsorship`, `ads` | commercial records (GROK-HANDOVER) |
| `GET /api/ops/dashboard/` | `read:billing` | commercial figures now, or `?week=latest`; `?format=md` |
| `GET /api/product-download/` | signed, 7 days | product file from the private `products` bucket |
| `GET /api/ops/metrics/` | ops token `read:metrics` | aggregate snapshot (see Ops API) |
| `GET/PATCH /api/ops/enquiries/` | `read:enquiries` / `write:enquiries` | list, change status |
| `GET/POST /api/ops/revenue/` | `read:metrics` / `write:revenue` | P&L + ledger; add revenue or cost entries |
| `POST /api/ops/conversions/` | `write:conversions` | affiliate network figures |
| `POST /api/ops/newsletter/` | `run:newsletter-test` | [TEST] copy of the next issue to ADMIN_EMAILS |
| `POST /api/ops/deploy/` | `run:deploy` | production deploy via `VERCEL_DEPLOY_HOOK_URL` (if the owner set it in Vercel) |
| `GET /api/admin/subscribers/?format=csv` | admin cookie | CSV download to your browser (the Subscribers tab's Export button). Never save it in the repo or a workflow artifact |

## Supabase tables you will use

- `ops_state`: `select * from ops_state;` shows `last_keepalive`.
- `flags`: kill switches. `update flags set enabled = false, updated_at = now() where key = 'collect';`
- `csp_reports_daily`: `select directive, blocked_host, sum(count) from csp_reports_daily where day > current_date - 7 group by 1, 2 order by 3 desc;`

## Security headers

`vercel.json` sets X-Content-Type-Options, Referrer-Policy, Permissions-Policy and X-Frame-Options on every page, and `no-store` + `X-Robots-Tag: noindex` on `/admin/` and `/api/` (except the cached public `/api/ads/`). The Content-Security-Policy ships as **Report-Only** first. Keep it Report-Only until `csp_reports_daily` has been clean for 7 consecutive days of production traffic, then rename the header key to `Content-Security-Policy` in a PR.

Reading the counts:
- Reports from Vercel previews (`*.vercel.app`) are dropped by `/api/csp-report/`. Rows recorded before that change stay in the table, so count the 7 days from its deploy.
- `font-src` / `data`: until December 2026 the build inlined six small JetBrains Mono subsets as `data:` URIs. `astro.config.mjs` now keeps every font as a file, so `data:` is not needed in `font-src`. Reports that continue after the deploy come from cached pages at first, then most likely browser extensions.
- `script-src` / `wasm-eval`: our bundle has no WebAssembly, so don't add `'wasm-unsafe-eval'` for it.

## Quality gate (CI)

`ci.yml` runs on every PR and every push to `main`. Every step must pass before merging:

1. `npx astro check` (TypeScript) · 2. `npm test` · 3. `npm run build` (Zod validates every content file) · 4. `npm run check:seo`
5. `scripts/checks/jsonld.mjs` · 6. `links.mjs` (internal links and assets resolve) · 7. `orphans.mjs` (every indexable page has 2+ inbound links from page content)
8. `editorial.mjs` and `duplicates.mjs` (unique titles and descriptions, no near-copies, no thin guides) · 9. `affiliate-disclosure.mjs` · 10. `eligibility.mjs` · 11. `budget.mjs` (JS under 50 KB gzipped per page, HTML under 1 MB)
12. `npm audit --omit=dev --audit-level=high` · 13. gitleaks secret scan over the full history

Run any check locally after `npm run build`, e.g. `node scripts/checks/editorial.mjs`.

## Publishing a Founder File or post: what the editorial gate needs

`scripts/checks/editorial.mjs` fails the build if public content breaks the editorial policy:

- **Sources:** files 10+, blog posts 3+, tools 2+, comparisons 4+, ideas 3+.
- **Fact check:** a `PASS` verdict. Either in the article's frontmatter:
  ```yaml
  factCheck:
    verdict: PASS
    checkedBy: Fact Checker
    checkedDate: 2026-11-14
  ```
  or in `src/data/factcheck.json` under `"files/<slug>"` / `"blog/<slug>"` (no article edit needed).
- **Sponsored** content (`sponsored: {sponsor, disclosure}`) must be a blog post, never a Founder File, file number or FactBox.
- **Evidence labels** in `<EvidenceLabel kind="…">` or `label:` fields must be one of Confirmed, Company-reported, Independently reported, Estimate, Our view.
- **Ages:** never "Name Surname, 41,"; write "born 1985" or "41 (as of December 2026)".
- Paragraphs with figures but no link or attribution are listed as warnings in the CI log, not failures.

Files #005–#012 have passed the fact check (verdicts in your `factcheck/` folder). To publish one: record its verdict (frontmatter or `factcheck.json`), set `draft: false`, open a PR, merge when green.

The six items live before the gate (`src/data/editorial-gate.json`: files #001–#004 and both blog posts) have no recorded verdict yet. They stay live, and the freshness report lists them until you record a verdict after re-checking. #004 (maarten-road-exemptions) also has 5 sources against the new minimum of 10. Never add new slugs to that list.

## Subscribers (double opt-in)

Statuses:
- `pending`: signed up, not confirmed.
- `active`: confirmed. Subscribers from before 006 count as confirmed.
- `unsubscribed`
- `bounced`
- `complained`: marked the email as spam.

The daily suppression sync only moves `active`/`pending` rows and never deletes. Each email carries a signed "Email preferences" link. The weekly issue goes only to `active` subscribers who have `prefs.weekly` on. To switch back to single opt-in in an emergency: `update flags set enabled = false where key = 'double_opt_in';`

## Enquiries and sponsorship deals

Enquiries arrive by email and in `enquiries` (status `new` → `replied` / `won` / `lost` / `spam`). For a sponsorship:
1. Create a `sponsorship_deals` row (stage `lead` → `proposal` → `won` → `delivered` → `invoiced` → `paid`). From `won` it writes an expected `revenue_entries` row, which becomes `paid` at stage `paid`.
2. Add the company to `src/data/sponsors.json` (CI then blocks coverage of it for 12 months) and to `sponsors`.

## Sponsors and eligibility

`src/data/sponsors.json` (public) lists paying companies: `[{"company": "Acme", "start": "2027-01-01", "end": "2027-03-31"}]`. `eligibility.mjs` fails the build if a public Founder File covers a company that paid in the last 12 months. Add the row when a deal is won.

## Freshness

The `freshness` issue is rewritten every Monday. Work through it top to bottom. After re-checking an article against its sources, set `lastVerified: YYYY-MM-DD` in its frontmatter (and `updatedDate` plus a dated correction note if anything changed). Run it any time: `gh workflow run weekly-report.yml`, or locally `node scripts/checks/freshness.mjs --print`.

## Dependencies

Dependabot opens weekly PRs for npm and GitHub Actions. Merge them when CI is green. 7 moderate advisories remain (css-what and fflate, through satori and the OG image tooling); their fixes need major upgrades, so they wait for Dependabot. CI blocks only high and critical advisories.

## Measurement

**Cookieless counts (always on).** Every page sends one beacon to `/api/collect/`: `{path, referrerHost, event}`. Events: `pageview`, `subscribe_view` (form half visible), `subscribe_submit`, `subscribe_confirmed`, `affiliate_click` (links to `/go/`), `outbound_click` (destination host only), `sponsor_enquiry`, `product_click`, `consultation_submit`, `calculator_used`, `service_cta_click` (a tier button on /services/; the tier slug is stored in `ref_host`). Add `data-track="product_click"` (or another event from the list) to any link to count it. Stored as daily totals in `analytics_daily`: no cookie, IP, user agent or ID. Bots are dropped, and each IP hash is limited to 60 events a minute. Kill switch: `flags.collect`.

**Google Analytics** loads only after a visitor clicks "Accept analytics" in the cookie notice (Consent Mode v2 defaults to denied). Expect GA numbers well below the first-party counts.

```sql
-- page views per day, last 14 days
select date, sum(count) from analytics_daily where event = 'pageview' and date > current_date - 14 group by 1 order by 1;
-- top pages this week
select path, sum(count) v from analytics_daily where event = 'pageview' and date > current_date - 7 group by 1 order by 2 desc limit 20;
-- service button clicks by tier
select ref_host as tier, sum(count) from analytics_daily where event = 'service_cta_click' and date > current_date - 30 group by 1 order by 2 desc;
-- where readers come from
select ref_host, sum(count) from analytics_daily where event = 'pageview' and ref_host <> '' and date > current_date - 30 group by 1 order by 2 desc;
```

**Search Console.** `scripts/gsc/fetch.mjs` (in daily-ops) fills `gsc_daily`: 16 months on the first run, then the last 10 days on each run. Daily SEO work starts from:
```sql
select * from gsc_opportunities limit 30;   -- positions 5–20, 50+ impressions, CTR under 3%, last 28 days
```
It needs one GitHub Actions secret, `GOOGLE_SERVICE_ACCOUNT_JSON`, whose service account is a user on the `sc-domain:aifounderfiles.com` property (steps: `docs/OWNER-ACTIONS.md`). While `gsc_daily` is empty, check the latest daily-ops log: "GSC fetch skipped" means the secret is missing; a 403 (and a `gsc-fetch` alert) means the service account has not been added to the property or the API is not enabled. After adding the secret: `gh workflow run daily-ops.yml`.

`gsc_opportunities` is a view over `gsc_daily`, so it needs no job of its own. It can be correctly empty while traffic is small: one page + query pair needs 50+ impressions in 28 days. Search Console also withholds rare queries, so `gsc_daily` totals are lower than the ones in its own interface.

Without the API secret, import CSV exports with `scripts/gsc/import-csv.mjs` (rows go to `gsc_import_rows`). Resubmit the sitemap: `node scripts/gsc/submit-sitemap.mjs` (needs the secret).

**Weekly report.** Every Monday an issue labelled `report` ("Weekly report 2026-W52") lists traffic, top pages and referrers, the subscribe funnel, affiliate and outbound clicks, subscriber counts, and GSC totals, movers and opportunities. Read it with `gh issue list --label report` and `gh issue view <n>`. Run it now: `gh workflow run weekly-report.yml`.

## Revenue and costs (ledger)

Nothing is seeded. Record only real, evidenced figures; never estimates.

```sql
insert into cost_entries (date, category, vendor, description, amount, currency, recurring, evidence_url)
values ('2026-12-01', 'domain', 'Namecheap', 'aifounderfiles.com renewal', 0.00, 'GBP', 'yearly', 'link to the invoice');

insert into revenue_entries (date, stream, source_ref, description, gross, fees, currency, status, evidence_url, created_by)
values ('2027-01-31', 'affiliate', 'network-statement-2027-01', 'Example network January statement', 0.00, 0.00, 'USD', 'confirmed', 'link', 'lead');

insert into fx_rates (date, currency, gbp_rate, source) values ('2027-01-31', 'USD', 0.79, 'ECB reference rate');  -- GBP per 1 unit

select * from v_monthly_pnl;   -- GBP per month; `unconverted` counts entries whose currency has no rate yet
```
Statuses: `expected` (not counted), `confirmed`, `paid` (both counted), `refunded` (not counted). Affiliate network figures go in `affiliate_conversions` (source `network-report` or `manual`) as well as `revenue_entries` once paid.

## Dependencies and the lockfile

**Never commit a `package-lock.json` generated on macOS** without checking it: `npm ci` on Linux rejects it (Astro's wasm32 fallback entries). When `package.json` changes on a branch, the `lockfile` workflow regenerates the lockfile on Linux. Download it with `gh run download <run-id> -n package-lock` and commit it. Dependabot PRs are already correct.

## Ops API

For actions that need the server (§20). Everything else is Git, GitHub Actions and Supabase.

**Auth.** `Authorization: Bearer $AIFF_OPS_TOKEN`. Only the SHA-256 of a token is stored, in `ops_tokens`, so you create and revoke tokens through Supabase MCP; nothing changes in Vercel. Every call is limited to 60 per minute per token and written to `ops_audit_log` (route, status and a summary with no personal data). Wrong token: `401 {"ok":false}`; missing scope: `403`. Needs migration 007.

**Create a token** (keep it in your own secret store; it is shown only once):

```sh
export AIFF_OPS_TOKEN=$(openssl rand -base64 48 | tr '+/' '-_' | tr -d '=')
printf %s "$AIFF_OPS_TOKEN" | shasum -a 256 | cut -d' ' -f1     # → <hash>
```

```sql
insert into ops_tokens (name, token_hash, scopes, expires_at)
values ('lead-2027', '<hash>', array['read:metrics','read:enquiries','write:enquiries','write:revenue','write:conversions','run:newsletter-test'], now() + interval '180 days');
```

Rotate: insert a new one, switch, then `update ops_tokens set revoked_at = now() where name = 'lead-2026';`. The monthly report lists tokens expiring within 30 days. Grant `run:deploy` only when needed.

| Scope | Allows |
|---|---|
| `read:metrics` | `GET /api/ops/metrics/`, `GET /api/ops/revenue/` |
| `read:enquiries` | `GET /api/ops/enquiries/` |
| `write:enquiries` | `PATCH /api/ops/enquiries/` |
| `write:revenue` | `POST /api/ops/revenue/` |
| `write:conversions` | `POST /api/ops/conversions/` |
| `run:newsletter-test` | `POST /api/ops/newsletter/` |
| `run:deploy` | `POST /api/ops/deploy/` |

```sh
H="Authorization: Bearer $AIFF_OPS_TOKEN"; B=https://aifounderfiles.com
curl -s -H "$H" $B/api/ops/metrics/
curl -s -H "$H" "$B/api/ops/enquiries/?status=new"
curl -s -X PATCH -H "$H" -H 'Content-Type: application/json' -d '{"id":"<uuid>","status":"replied"}' $B/api/ops/enquiries/
curl -s -H "$H" $B/api/ops/revenue/
curl -s -X POST -H "$H" -H 'Content-Type: application/json' -d '{"kind":"revenue","date":"2027-01-31","stream":"affiliate","status":"confirmed","gross":42.10,"fees":0,"currency":"USD","description":"Example programme January payout","source_ref":"example-2027-01","evidence_url":"https://..."}' $B/api/ops/revenue/
curl -s -X POST -H "$H" -H 'Content-Type: application/json' -d '{"kind":"cost","date":"2027-01-05","category":"domain","vendor":"Registrar","amount":9.99,"currency":"GBP","recurring":"yearly","evidence_url":"https://..."}' $B/api/ops/revenue/
curl -s -X POST -H "$H" -H 'Content-Type: application/json' -d '{"rows":[{"date":"2027-01-31","slug":"example-tool","programme":"Example","orders":3,"revenue":36,"currency":"USD","source":"network-report"}]}' $B/api/ops/conversions/
curl -s -X POST -H "$H" -H 'Content-Type: application/json' -d '{}' $B/api/ops/newsletter/
```

Audit: `select at, route, method, status, summary from ops_audit_log order by at desc limit 50;`

## Admin page (/admin/)

Tabs: **Overview** (deployed commit, open `ops-alert` issues, subscribers by status, page views, affiliate clicks, new enquiries, Search Console totals, last issue, failed sign-ins), **Newsletters**, **Subscribers** (filter by status including pending and complained; Export CSV), **Advertisements**, **Enquiries** (filter, change status, reply by email), **Revenue** (monthly P&L and ledger; add entries with evidence), **Affiliates** (registry, 30-day clicks, conversions), **Content** (every content entry: status, go-live date, fact-check verdict, sources, flags such as "scheduled without a PASS verdict" or "not verified in 180+ days"; built from the repo files, served only after sign-in).

Security: one shared `ADMIN_PASSWORD` (never print or commit it). 5 failed sign-ins per 15 minutes from one address blocks that address for the rest of the window. Sessions last `ADMIN_SESSION_DAYS` (Vercel env, 1–30, default 7). Every state-changing request must come from the site itself (Origin/Referer check) and is written to `ops_audit_log` with `actor = 'admin'`. Most tabs need migrations 005–007; until then they say so.

## Backups and restore

`weekly-backup.yml` runs daily: all tables (except short-lived rate-limit counters) and the `issues`, `ads`, `products` and `lead-magnets` buckets (capped at 400 MB), tarred and encrypted with `age` to `BACKUP_AGE_RECIPIENT`, uploaded as the artifact `aiff-backup` (30 days) with a `manifest.json` of row counts only. Plaintext never leaves the runner. Content is in Git. Restore steps: `docs/RUNBOOK.md`.

## Routines for AI Founder Files Lead (judgement work; not automated)

**Daily**
- `gh issue list --label ops-alert` and the rolling `freshness` issue; fix or escalate.
- Search Console opportunities: `select * from gsc_opportunities limit 20;`
- Research and write or improve content through PRs (docs/CONTENT.md; the editorial gate must pass).
- Enquiries: the admin Enquiries tab or `GET /api/ops/enquiries/?status=new`; reply, then set the status.
- Post to X.

**Weekly**
- One Founder File (scheduled for Sunday with a PASS verdict, so Saturday's build approves it), three SEO articles, three refreshes of existing articles.
- Saturday: check the build (`gh run list --workflow weekly-newsletter-build.yml -L 2`); if it made a draft, review on /admin/.
- Sunday after 08:00: confirm the send (`gh run list --workflow weekly-newsletter-send.yml -L 3`).
- Monday: read the weekly report issue. Affiliate and backlink prospecting.
- Supabase advisors: `getAdvisors` (security and performance); fix or record findings.

**Monthly**
- Read the `monthly-report` issue: P&L, dependency audit, rollback drill, token expiry. Strategy review; record real costs and revenue with evidence (never estimates).
