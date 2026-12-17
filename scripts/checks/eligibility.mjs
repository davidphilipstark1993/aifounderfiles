// Editorial policy: a company that has paid us in the last 12 months is not eligible for coverage.
// Fails if a public Founder File covers a company listed in src/data/sponsors.json whose deal ended
// (or started, if ongoing) less than 12 months ago. sponsors.json is public and git-tracked:
// [{"company": "Acme", "start": "2027-01-01", "end": "2027-03-31"}]. The Lead adds a row when a deal is won.
import fs from 'node:fs';
import { loadContent } from '../lib/content.mjs';
import { report } from '../lib/dist.mjs';

export const norm = (s) => String(s ?? '').toLowerCase().replace(/\b(inc|ltd|llc|limited|plc|corp|co)\b\.?/g, '').replace(/[^a-z0-9]/g, '');

export function ineligible(files, sponsors, now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  const recent = sponsors.filter((s) => new Date(s.end ?? now) >= cutoff && new Date(s.start) <= now);
  return files.flatMap((f) => {
    const hit = recent.find((s) => norm(s.company) && norm(s.company) === norm(f.data.company?.name));
    return hit ? [`${f.collection}/${f.slug}: covers ${f.data.company.name}, a sponsor in the last 12 months (${hit.start} to ${hit.end ?? 'ongoing'})`] : [];
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sponsors = fs.existsSync('src/data/sponsors.json') ? JSON.parse(fs.readFileSync('src/data/sponsors.json', 'utf8')) : [];
  const files = loadContent(['files']).filter((f) => f.public);
  report('eligibility', ineligible(files, sponsors));
}
