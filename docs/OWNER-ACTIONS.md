# One-time actions outside the code

Everything here is free (£0). Each item says why it is needed, exactly what to do, and what stays off until it is done. Items are added by each transformation phase and ticked off here when done.

## For AI Founder Files Lead to apply via Supabase MCP

Apply in order with `applyMigration` (or `executeSql`) on project `rmheearjtbclgsymtfoh`. Each file is idempotent (safe to run twice) and has an undo script in `supabase/migrations/down/`.

1. **`supabase/migrations/004_ops_core.sql`** (Phase 1)
   - **Why:** the daily keep-alive records its heartbeat in `ops_state`; `flags` holds the kill switches; `/api/csp-report/` counts CSP violations in `csp_reports_daily`.
   - **Until applied:** the keep-alive still runs (it reads `newsletter_issues`), CSP reports are dropped quietly, and kill switches are not available.
   - **Check:** `select key, enabled from flags;` returns 4 rows.

After applying, run `getAdvisors` (security) and confirm RLS is on for the new tables.

## For David (owner)

1. **Supabase: keep the project restored.** Done 17 Dec 2026. Daily Ops now queries it twice a day, so it should not pause again. If an `ops-alert` issue titled "Supabase paused" appears, restore it the same day: the restore window for a paused free project is limited.
2. **DMARC record (DNS, Namecheap).**
   - **Why:** aifounderfiles.com has SPF and SendGrid domain authentication but no DMARC record, which hurts deliverability and lets others spoof the domain.
   - **Steps:** Namecheap > Domain List > aifounderfiles.com > Advanced DNS > Add new record: Type `TXT`, Host `_dmarc`, Value `v=DMARC1; p=none; rua=mailto:info@aifounderfiles.com`. After a few weeks of clean reports, consider `p=quarantine`.
   - **Until done:** nothing breaks; email is a little more likely to land in spam.
