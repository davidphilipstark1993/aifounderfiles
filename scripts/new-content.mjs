// Scaffolds a new content file from its collection's template, as a draft.
//   node scripts/new-content.mjs file my-founder-slug
//   node scripts/new-content.mjs blog my-post-slug
// Other types (tool, idea, comparison, product, founder, company, solution, guide) work once their template exists in
// src/content/<collection>/_template-*.md. Refuses to overwrite an existing file.
import fs from 'node:fs';
import path from 'node:path';

export const TYPES = {
  file: 'files',
  blog: 'blog',
  tool: 'tools',
  idea: 'ideas',
  comparison: 'comparisons',
  product: 'products',
  founder: 'founders',
  company: 'companies',
  solution: 'solutions',
  guide: 'guides',
};

export function scaffold(type, slug, { root = '.', today = new Date() } = {}) {
  const collection = TYPES[type];
  if (!collection) throw new Error(`Unknown type "${type}". Use one of: ${Object.keys(TYPES).join(', ')}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) throw new Error('The slug must be lowercase words joined by hyphens, e.g. jane-doe-acme');
  const dir = path.join(root, 'src/content', collection);
  const template = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.startsWith('_template'));
  if (!template) throw new Error(`No template in ${dir}`);
  const target = path.join(dir, `${slug}.md`);
  if (fs.existsSync(target)) throw new Error(`${target} already exists`);
  let text = fs.readFileSync(path.join(dir, template), 'utf8');
  // Every new file starts as a draft, dated today; the Lead sets status/publishDate when it is ready.
  text = text.replace(/^draft:\s*\w+\s*$/m, 'draft: true');
  if (!/^draft:/m.test(text) && !/^status:/m.test(text)) text = text.replace(/^---\n/, '---\ndraft: true\n');
  text = text.replace(/^status:.*$/m, 'status: draft');
  text = text.replace(/^publishDate:.*$/m, `publishDate: ${today.toISOString().slice(0, 10)}`);
  fs.writeFileSync(target, text);
  return target;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [type, slug] = process.argv.slice(2);
  try {
    console.log(`Created ${scaffold(type, slug)} (draft). Fill it in, then see docs/CONTENT.md to schedule it.`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
