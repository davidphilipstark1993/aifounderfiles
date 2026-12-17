// The content pipeline for the admin Content tab, from the content files on disk.
import fs from 'node:fs';
import { loadContent } from '../../scripts/lib/content.mjs';
import { effectiveStatus, isLive, londonDayStart } from '../../src/lib/publishing.mjs';

export const STALE_DAYS = 180;

export interface PipelineItem {
  collection: string;
  slug: string;
  title: string;
  status: string;
  live: boolean;
  publishDate: string | null;
  goesLive: string | null;
  factCheck: string;
  sources: number;
  lastVerified: string | null;
  flags: string[];
}

const iso = (d: unknown) => (d ? new Date(d as string).toISOString().slice(0, 10) : null);

export function contentPipeline(now = new Date(), factcheckFile = 'src/data/factcheck.json'): PipelineItem[] {
  let verdicts: Record<string, { verdict?: string }> = {};
  try {
    verdicts = JSON.parse(fs.readFileSync(factcheckFile, 'utf8')).verdicts ?? {};
  } catch {
    // no factcheck file
  }
  return loadContent(undefined, now)
    .map((i: { collection: string; slug: string; data: Record<string, any>; public: boolean }) => {
      const d = i.data;
      const status = effectiveStatus(d);
      const live = isLive(i.collection, d, now);
      const verdict = d.factCheck?.verdict ?? verdicts[`${i.collection}/${i.slug}`]?.verdict ?? 'none';
      const verified = d.lastVerified ?? d.updatedDate ?? d.publishDate;
      const flags: string[] = [];
      if (status === 'draft' && d.publishDate && new Date(d.publishDate) < now) flags.push('draft past its date');
      if (live && verified && (now.getTime() - new Date(verified).getTime()) / 86_400_000 > STALE_DAYS) flags.push(`not verified in ${STALE_DAYS}+ days`);
      if (status === 'scheduled' && verdict !== 'PASS') flags.push('scheduled without a PASS verdict');
      return {
        collection: i.collection,
        slug: i.slug,
        title: String(d.title ?? d.name ?? i.slug),
        status,
        live,
        publishDate: iso(d.publishDate),
        goesLive: status === 'scheduled' && d.publishDate ? londonDayStart(d.publishDate).toISOString() : null,
        factCheck: verdict,
        sources: (d.sources ?? []).length,
        lastVerified: iso(verified),
        flags,
      };
    })
    .sort((a: PipelineItem, b: PipelineItem) => Number(a.live) - Number(b.live) || String(b.publishDate).localeCompare(String(a.publishDate)));
}
