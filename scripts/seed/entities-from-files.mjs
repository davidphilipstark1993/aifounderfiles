// Seeds founder and company entries from data ALREADY in the Founder Files (frontmatter, the file's own
// "The short version" lines and its sources). It invents nothing: every value is copied, and anything
// missing stays missing. Every entry is written as status: draft. The copied lines were written for a
// dated article ("this year", "now") and must be rewritten as a 150+ word sourced summary before the
// Lead publishes the page (src/lib/entity-index.mjs, docs/CONTENT.md).
//   node scripts/seed/entities-from-files.mjs            # from live files, skips entries that exist
//   node scripts/seed/entities-from-files.mjs --all      # from draft files too
//   node scripts/seed/entities-from-files.mjs --dry-run  # print what would be written
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { isLive } from '../../src/lib/publishing.mjs';

export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const named = (v) => (v && !/^undisclosed$/i.test(String(v).trim()) ? String(v).trim() : undefined);
export const isSingleCompany = (name) => !/^withheld/i.test(name) && !/,| and /.test(name);

/** "- **Who:** …" and "- **What:** …" from the file's "The short version" section, as plain text. */
export function shortLines(body) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => /^##\s+The short version\s*$/.test(l));
  if (start === -1) return {};
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim();
  const pick = (label) => {
    const l = lines.slice(start + 1, end === -1 ? undefined : end).find((x) => x.startsWith(`- **${label}:**`));
    return l ? plain(l.replace(`- **${label}:**`, '')) : undefined;
  };
  return { who: pick('Who'), what: pick('What') };
}

/** Joins copied lines as sentences: capital first letter, closing full stop. */
export const sentences = (...parts) =>
  parts
    .filter(Boolean)
    .map((p) => p.trim().replace(/^[a-z]/, (c) => c.toUpperCase()).replace(/([^.!?])$/, '$1.'))
    .join(' ');

export function entitiesFor(slug, data, body, { draft = false } = {}) {
  const verified = new Date(data.updatedDate ?? data.publishDate).toISOString().slice(0, 10);
  const sources = (data.sources ?? []).map((s) => ({ title: s.title, url: s.url }));
  const { who, what } = shortLines(body);
  const company = data.company ?? {};
  const companySlug = isSingleCompany(company.name ?? '') ? slugify(company.name) : undefined;
  const status = 'draft';
  void draft;
  const people = data.founder.people?.length ? data.founder.people.map((p) => ({ name: p.name, role: p.jobTitle })) : [{ name: data.founder.name, role: data.founder.role }];
  const founders = people.map((p) => {
    const m = p.name.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const name = m ? m[1] : p.name;
    const aliases = m && !/withheld/i.test(m[2]) ? [m[2]] : [];
    return {
      slug: slugify(name),
      data: {
        name,
        ...(aliases.length ? { aliases } : {}),
        roles: [p.role],
        ...(companySlug ? { companies: [companySlug] } : {}),
        ...(data.founder.linkedin && !data.founder.people ? { links: { linkedin: data.founder.linkedin } } : {}),
        summary: sentences(who, what),
        ...(data.aiUseCase ? { aiUseCase: data.aiUseCase } : {}),
        coverage: data.coverage ?? 'built-with-ai',
        tags: data.tags ?? [],
        status,
        lastVerified: verified,
        sources,
      },
    };
  });
  const companies = companySlug
    ? [
        {
          slug: companySlug,
          data: {
            name: company.name,
            ...(company.website ? { website: company.website } : {}),
            ...(named(company.founded) ? { founded: named(company.founded) } : {}),
            ...(named(company.hq) ? { hq: named(company.hq) } : {}),
            sector: company.sector,
            ...(named(company.businessModel) ? { businessModel: company.businessModel } : {}),
            ...(named(company.stage) ? { stage: company.stage } : {}),
            ...(named(company.funding) ? { funding: { amount: company.funding } } : {}),
            founders: founders.map((f) => f.slug),
            summary: sentences(what, named(company.businessModel) && `Business model: ${company.businessModel}`),
            status,
            lastVerified: verified,
            sources,
          },
        },
      ]
    : [];
  return { founders, companies, from: slug };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = new Set(process.argv.slice(2));
  const dir = 'src/content/files';
  let written = 0;
  for (const f of fs.readdirSync(dir).filter((f) => /^[^_].*\.md$/.test(f))) {
    const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    const live = isLive('files', data);
    if (!live && !args.has('--all')) continue;
    const out = entitiesFor(f.replace(/\.md$/, ''), data, content, { draft: !live });
    for (const [collection, list] of [['founders', out.founders], ['companies', out.companies]]) {
      for (const e of list) {
        const target = `src/content/${collection}/${e.slug}.md`;
        if (fs.existsSync(target)) continue;
        const text = matter.stringify(`<!-- Seeded from src/content/files/${out.from}.md by scripts/seed/entities-from-files.mjs. Expand the summary (150+ sourced words) before this page is indexed. -->\n`, e.data);
        if (args.has('--dry-run')) console.log(`--- ${target}\n${text}`);
        else fs.writeFileSync(target, text);
        written++;
      }
    }
  }
  console.log(`${written} entr${written === 1 ? 'y' : 'ies'} ${args.has('--dry-run') ? 'would be written' : 'written'}.`);
}
