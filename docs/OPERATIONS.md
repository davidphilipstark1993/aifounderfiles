# Operations guide for AI Founder Files Lead

How the site runs day to day without development work. The control plane is **Git + GitHub Actions + Supabase**: content, schedules, redirects and config are files in this repo; operational data lives in Supabase tables you can query with the Supabase MCP. This guide grows with each transformation phase.

## Scheduled workflows

| Workflow | Schedule (UTC) | Does | On failure |
|---|---|---|---|
| `daily-ops.yml` | 05:30, 17:30 | Supabase keep-alive, live health checks, TLS expiry | `ops-alert` issue per problem (closes itself on recovery) + email |
| `daily-rebuild.yml` | 00:10 | asks Vercel for a deploy so date-driven changes go live | (Phase 4 adds retries and alerts) |
| `weekly-newsletter-send.yml` | Sun 08:00, 10:00, 13:00 | sends the oldest approved PDF issue; one issue per ISO week | `ops-alert` issue `weekly-newsletter-send` + email |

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
