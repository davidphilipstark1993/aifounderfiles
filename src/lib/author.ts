// The person behind the site (src/data/author.json). Everything here switches on together once the owner
// has filled in at least a name and a bio. Until then AUTHOR is null and no page names anyone.
import data from '../data/author.json' with { type: 'json' };
import { SITE } from './site.ts';

export interface Author {
  name: string;
  role: string;
  bio: string;
  photo: string;
  links: { label: string; url: string }[];
  humanChecks: string;
}

export const AUTHOR_PATH = '/about/#author';
export const AUTHOR_ID = `${SITE.url}${AUTHOR_PATH}`;

/** The author, or null while the name or bio is missing. */
export const resolveAuthor = (d: Author): Author | null => (d.name.trim() && d.bio.trim() ? d : null);
export const AUTHOR = resolveAuthor(data as Author);

/** The name in a byline. Pages credited to the publication show the author once there is one. */
export const bylineName = (author: string, person = AUTHOR) => (author === SITE.name && person ? person.name : author);

/** Person structured data for the author. Only what author.json says. */
export const authorPersonLd = (p: Author) => ({
  '@type': 'Person',
  '@id': AUTHOR_ID,
  name: p.name,
  url: AUTHOR_ID,
  ...(p.role && { jobTitle: p.role }),
  ...(p.photo && { image: new URL(p.photo, SITE.url).href }),
  ...(p.links.length && { sameAs: p.links.map((l) => l.url) }),
});

/** `author` for an Article or BlogPosting. */
export const authorLd = (author: string, person = AUTHOR) => {
  if (person && bylineName(author, person) === person.name) return authorPersonLd(person);
  return author === SITE.name
    ? { '@type': 'Organization', '@id': `${SITE.url}/#organization`, name: SITE.name, url: SITE.url }
    : { '@type': 'Person', name: author };
};
