// Stops a post going live with a question to the owner still in it: [DAVID: ...] (any case, any spacing).
// Runs in `npm run build`, so Vercel refuses to deploy it too. Drafts may contain notes; anything published or
// scheduled may not, even if its date hasn't come.
import { loadContent } from '../lib/content.mjs';
import { report } from '../lib/dist.mjs';
import { effectiveStatus } from '../../src/lib/publishing.mjs';

// A Markdown link such as [David Stark](...) is not a note.
const NOTE = /\[\s*DAVID\b(?:[^\]]*\](?!\()|\s*:)/gi;

/** Every owner note in an entry's text or frontmatter. */
export const ownerNotes = (item) => [...`${JSON.stringify(item.data)}\n${item.body}`.matchAll(NOTE)].map((m) => m[0].replace(/\s+/g, ' '));

export const unansweredNotes = (items) =>
  items.filter((i) => !['draft', 'retired'].includes(effectiveStatus(i.data))).flatMap((i) => ownerNotes(i).map((n) => `${i.file}: answer or remove "${n.slice(0, 90)}" before publishing`));

if (import.meta.url === `file://${process.argv[1]}`) report('owner notes', unansweredNotes(loadContent()));
