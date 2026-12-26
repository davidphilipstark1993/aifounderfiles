# Runbook: incidents, rollback and restore

For AI Founder Files Lead and the owner. Day-to-day operations are in `docs/OPERATIONS.md`.

## First five minutes

1. `gh issue list --label ops-alert`: what is already known.
2. `curl -s https://aifounderfiles.com/api/ops/health/`: which commit is live (`version`).
3. `gh run list --limit 10`: did a deploy, send or check just fail?
4. Decide: **switch something off** (flags, below), **roll back code**, or **restore data**. In that order, least to most drastic.

## 1. Kill switches (seconds, no deploy)

Feature flags live in Supabase table `flags` and are re-read within about a minute.

```sql
update flags set enabled = false, updated_at = now() where key = 'affiliate_redirects'; -- /go/ links send readers home
update flags set enabled = false, updated_at = now() where key = 'enquiry_form';        -- contact and sponsor forms say "email us"
update flags set enabled = false, updated_at = now() where key = 'collect';             -- stop first-party analytics events
update flags set enabled = false, updated_at = now() where key = 'product_webhook';     -- ignore checkout webhooks
update flags set enabled = false, updated_at = now() where key = 'double_opt_in';       -- back to single opt-in (only with the Lead's decision)
update flags set enabled = false, updated_at = now() where key = 'sponsor_metrics';     -- /sponsor/ shows no live numbers
select key, enabled, updated_at from flags order by key;
```

To stop **new** service payments: `update flags set enabled = false, updated_at = now() where key = 'service_billing';`. Existing subscriptions keep renewing in Stripe, and their payments keep being recorded.

## 2. Roll back code

A bad deploy (pages broken, a function erroring):

```sh
git log --oneline -5 origin/main          # find the bad merge
git revert -m 1 <merge-sha>               # or: git revert <sha> for a plain commit
git push origin HEAD:main                 # CI runs; Vercel deploys the revert
```

Pushing to `main` needs a pull request when branch protection is on: open a PR from a `revert/...` branch and merge it once `ci` is green. Faster, without Git: the owner can use **Instant Rollback** in the Vercel dashboard (Deployments → the last good one → Promote/Rollback). Afterwards, check that `/api/ops/health/` shows the expected `version`.

## 3. Roll back the database

Every migration in `supabase/migrations/` has an undo script in `supabase/migrations/down/`. Apply them newest first, through Supabase MCP (`apply_migration` or `execute_sql`). Undo scripts drop what the migration added, **including its data**: take or confirm a backup first (section 4). `down/006` refuses to run while `pending` or `complained` subscribers exist; handle those rows first.

## 4. Restore data from a backup

Backups: `weekly-backup.yml`, daily at 03:00 UTC, encrypted with `age`. Only the owner's offline private key can open them.

```sh
gh run list --workflow weekly-backup.yml --status success -L 5          # pick a run
gh run download <run-id> --name aiff-backup --dir ./aiff-backup          # the .age file + manifest.json
node scripts/backup/restore.mjs --drill --archive ./aiff-backup/*.age --manifest ./aiff-backup/manifest.json
```

The drill needs no key. It checks that the file is encrypted, its checksum matches, the backup is under 48 hours old and every table is present, and it compares row counts with the live database. Then, on the owner's machine (requires `age`, Node and the Supabase env vars):

```sh
export SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=...      # from the owner's password manager; never commit
node scripts/backup/restore.mjs --archive ./aiff-backup/*.age --identity ~/aiff-backup-key.txt
#   → DRY RUN: decrypts to a temporary folder and prints backup rows vs live rows per table
node scripts/backup/restore.mjs --archive ./aiff-backup/*.age --identity ~/aiff-backup-key.txt --apply --tables flags,revenue_entries
#   → upserts only the named tables, matching on the primary key; never deletes rows
```

- Restore what was damaged, not everything. Restoring `newsletter_subscribers` can bring back people who unsubscribed after the backup: run `gh workflow run daily-ops.yml` straight afterwards, so the SendGrid suppression sync marks them unsubscribed again, and never send before that has run.
- Generated columns (`newsletter_issues.issue_number`, `revenue_entries.net`) are recomputed; a deleted issue that is re-created gets a new number.
- Storage files are in the printed folder's `storage/<bucket>/`; upload them back with the Supabase dashboard or `supabase storage cp`.
- Delete the decrypted folder when done: it holds personal data.

The monthly workflow runs the drill automatically and reports it in the `monthly-report` issue.

## 5. Newsletter problems

- **Blocked: the page isn't live.** The issue stays approved. Publish the file (or fix the PDF), then `gh workflow run weekly-newsletter-send.yml -f mode=send`.
- **Stopped part-way** (status `sending` or `failed`). Check SendGrid's activity feed, then `gh workflow run weekly-newsletter-send.yml -f mode=send -f resume=true` (or Resume on /admin/). Resume skips everyone already recorded in `newsletter_sends`.
- **Cancel an approved issue before Sunday.** Press Unapprove on /admin/ (back to draft), or `update newsletter_issues set status = 'draft', approved_at = null where issue_number = <n> and status = 'approved';`
- **Wrong issue already sent.** Emails can't be recalled. Send a short correction as the next issue; record what happened in the issue.

## 6. Supabase paused

The free plan pauses after a week without activity; daily-ops queries it twice a day to prevent that. If `ops-alert` "Supabase paused" appears: Supabase MCP `restoreProject("rmheearjtbclgsymtfoh")` (or the dashboard), then `gh workflow run daily-ops.yml`. Static pages keep working while it is paused; sign-ups, the admin page and sends do not.

## 7. A leaked secret

1. Rotate it at the source (Supabase service key, SendGrid key, `ADMIN_PASSWORD`, `LINK_SIGNING_SECRET`, an ops token).
2. Update it where it is used: GitHub secrets (`gh secret set NAME`) and/or Vercel env (owner).
3. For an ops token: `update ops_tokens set revoked_at = now() where name = '...';`, effective immediately.
4. Check `ops_audit_log` for use you don't recognise.
5. If it reached the public repo: rotating is the fix; history rewrites don't help once it is public.
