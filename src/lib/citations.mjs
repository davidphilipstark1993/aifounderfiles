// Numbered citations. In a file's Markdown (or an `atAGlance` line) write, straight after the figure:
//   [^source-id]            links to that source in the Sources list
//   [^source-id:claim]      same, labelled "founder's claim"
//   [^source-id:reported]   same, labelled "independently reported"
//   [^source-id:checked]    same, labelled "checked by us": only for a figure read in a primary record
//   [^unconfirmed]          no source found: labelled "unconfirmed", and listed in OWNER-TODO.md
// source-id is the `id` of an entry in the file's `sources`. The number shown is its place in that list.
// An id that isn't in the list stops the build. scripts/checks/citations.mjs checks the rest.

export const LABELS = { claim: 'founder’s claim', reported: 'independently reported', checked: 'checked by us' };
const MARK = /\[\^([a-z0-9][a-z0-9-]*)(?::([a-z]+))?\]/g;

/** Every marker in a piece of text, in order: [{id, label}]. */
export const citationsIn = (text = '') => [...text.matchAll(MARK)].map((m) => ({ id: m[1], label: m[2] }));

/** The text without its markers ("unconfirmed" stays, in brackets), for anything that isn't a web page: email, PDF, feeds, word counts. */
export const stripCitations = (text = '') => text.replace(MARK, (_, id) => (id === 'unconfirmed' ? ' (unconfirmed)' : ''));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A renderer that remembers how often each source has been cited, so every link has its own id to come back to. */
export function citer(sources = [], prefix = 'cite') {
  const seen = new Map();
  return (id, label) => {
    if (id === 'unconfirmed') return ' <span class="cite-label cite-label--unconfirmed">unconfirmed</span>';
    const i = sources.findIndex((s) => s.id === id);
    if (i === -1) throw new Error(`Citation [^${id}] has no matching source id`);
    if (label && !LABELS[label]) throw new Error(`Citation [^${id}:${label}] uses an unknown label`);
    const k = (seen.get(id) ?? 0) + 1;
    seen.set(id, k);
    const tag = label ? ` <span class="cite-label">${LABELS[label]}</span>` : '';
    return `${tag}<sup class="cite" id="${prefix}-${i + 1}-${k}"><a href="#source-${i + 1}" aria-label="Source ${i + 1}: ${esc(sources[i].title)}">${i + 1}</a></sup>`;
  };
}

/** Plain text with markers and **bold** → safe HTML. Used for frontmatter lines. */
export function citedHtml(text, cite) {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    out += esc(text.slice(last, m.index)) + cite(m[1], m[2]);
    last = m.index + m[0].length;
  }
  return (out + esc(text.slice(last))).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

/** For the Sources list: the ids of every place each source is cited, in reading order. */
export function backlinks(sources = [], glance = '', body = '', steps = '') {
  const parts = [['glance', glance], ['cite', body], ['step', steps]].map(([prefix, text]) => ({ prefix, cited: citationsIn(text) }));
  return sources.map((s, i) =>
    s.id ? parts.flatMap(({ prefix, cited }) => cited.filter((c) => c.id === s.id).map((_, k) => `${prefix}-${i + 1}-${k + 1}`)) : [],
  );
}

/** The "At a glance" lines in the order the page shows them. */
export const glanceText = (g) => (g ? [g.built, g.cost, g.tools, g.firstCustomer, g.copy].filter(Boolean).join('\n') : '');

const SKIP = new Set(['code', 'inlineCode', 'html', 'yaml', 'definition']);

/** Sätteri mdast plugin (astro.config.mjs): turns markers in the body into links. */
export const citationPlugin = {
  name: 'aiff-citations',
  before(root, ctx) {
    const cite = citer(ctx.data?.astro?.frontmatter?.sources ?? []);
    const walk = (node) => {
      for (const child of node.children ?? []) {
        if (SKIP.has(child.type)) continue;
        if (child.type !== 'text') {
          walk(child);
          continue;
        }
        const out = [];
        let last = 0;
        for (const m of child.value.matchAll(MARK)) {
          if (m.index > last) out.push({ type: 'text', value: child.value.slice(last, m.index) });
          out.push({ type: 'html', value: cite(m[1], m[2]) });
          last = m.index + m[0].length;
        }
        if (!out.length) continue;
        if (last < child.value.length) out.push({ type: 'text', value: child.value.slice(last) });
        ctx.replaceNode(child, out);
      }
    };
    walk(root);
  },
};
