# Operations guide for AI Founder Files Lead

How the site runs day to day without development work. The control plane is **Git + GitHub Actions + Supabase**: content, schedules, redirects and config are files in this repo; operational data lives in Supabase tables you can query with the Supabase MCP. This guide grows with each transformation phase.

## Scheduled workflows

| Workflow | Schedule (UTC) | Does | On failure |
|---|---|---|---|
| `daily-ops.yml` | 05:30, 17:30 | Supabase keep-alive, live health checks, TLS expiry | `ops-alert` issue per problem (closes itself on recovery) + email |
| `daily-rebuild.yml` | 00:10 | asks Vercel for a deploy so date-driven changes go live | (Phase 4 adds retries and alerts) |
| `weekly-newsletter-send.yml` | Sun 08:00, 10:00, 13:00 | sends the oldest approved PDF issue; one issue per ISO week | `ops-alert` issue `weekly-newsletter-send` + email |
| `weekly-report.yml` | Mon 06:00 | rolling `freshness` issue (overdue drafts, stale content, broken sources, pre-gate items) + orphan list | `ops-alert` `weekly-report` |
| `ci.yml` | every PR and push to `main` | the quality gate below | the PR shows red |

GitHub starts scheduled jobs late, sometimes by hours. That is why the send and the checks have several slots.

### Useful `gh` commands

```sh
gh issue list --label ops-alert                     # anything broken right now
gh run list --limit 10                              # recent workflow runs
gh workflow run daily-ops.yml                       # run the checks now
gh workflow run weekly-newsletter-send.yml -f mode=dry-run   # what would Sunday send? (also checks the links are live)
gh workflow run weekly-newsletter-send.yml -f mode=test      # one copy to ADMIN_EMAILS, records nothing
gh workflow run weekly-newsletter-send.yml -f mode=send      # send now (still one issue per week)
gh workflow run weekly-newsletter-send.yml -f mode=send -f resume=true   # finish a send that stopped part-way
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

## Supabase tables you will use

- `ops_state`: `select * from ops_state;` shows `last_keepalive`.
- `flags`: kill switches. `update flags set enabled = false, updated_at = now() where key = 'collect';`
- `csp_reports_daily`: `select directive, blocked_host, sum(count) from csp_reports_daily where day > current_date - 7 group by 1, 2 order by 3 desc;`

## Security headers

`vercel.json` sets X-Content-Type-Options, Referrer-Policy, Permissions-Policy and X-Frame-Options on every page, and `no-store` + `X-Robots-Tag: noindex` on `/admin/` and `/api/` (except the cached public `/api/ads/`). The Content-Security-Policy ships as **Report-Only** first. After at least one deploy, check `csp_reports_daily`; once it shows only expected noise, rename the header key to `Content-Security-Policy` in a PR.

## Quality gate (CI)

`ci.yml` runs on every PR and every push to `main`. Every step must pass before merging:

1. `npx astro check` (TypeScript) · 2. `npm test` · 3. `npm run build` (Zod validates every content file) · 4. `npm run check:seo`
5. `scripts/checks/jsonld.mjs` · 6. `links.mjs` (internal links and assets resolve) · 7. `orphans.mjs` (every indexable page has 2+ inbound links from page content)
8. `editorial.mjs` · 9. `affiliate-disclosure.mjs` · 10. `eligibility.mjs` · 11. `budget.mjs` (JS under 50 KB gzipped per page, HTML under 1 MB)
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

## Sponsors and eligibility

`src/data/sponsors.json` (public) lists paying companies: `[{"company": "Acme", "start": "2027-01-01", "end": "2027-03-31"}]`. `eligibility.mjs` fails the build if a public Founder File covers a company that paid in the last 12 months. Add the row when a deal is won.

## Freshness

The `freshness` issue is rewritten every Monday. Work through it top to bottom. After re-checking an article against its sources, set `lastVerified: YYYY-MM-DD` in its frontmatter (and `updatedDate` plus a dated correction note if anything changed). Run it any time: `gh workflow run weekly-report.yml`, or locally `node scripts/checks/freshness.mjs --print`.

## Dependencies

Dependabot opens weekly PRs for npm and GitHub Actions. Merge them when CI is green. 7 moderate advisories remain (css-what and fflate, through satori and the OG image tooling); their fixes need major upgrades, so they wait for Dependabot. CI blocks only high and critical advisories.
