// Pure helpers for the weekly send (unit-tested in tests/newsletter-schedule.test.ts).

/** Monday 00:00 UTC of the ISO week containing `now`. */
export function isoWeekStart(now = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7; // Sunday = 7
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
}

/** ISO week label, e.g. "2026-W51". */
export function isoWeekLabel(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * The Founder File web page an issue belongs to, if it can be told from the upload.
 * PDFs are named like "file-005-tony-dinh-typingmind.pdf"; a note may also contain the page URL.
 */
export function fileSlugForIssue(issue: { pdf_name?: string | null; note?: string | null }): string | undefined {
  const fromNote = issue.note?.match(/aifounderfiles\.com\/files\/([a-z0-9-]+)\/?/i)?.[1];
  if (fromNote) return fromNote.toLowerCase();
  const fromName = issue.pdf_name?.match(/^file-\d+-([a-z0-9-]+)\.pdf$/i)?.[1];
  return fromName?.toLowerCase();
}
