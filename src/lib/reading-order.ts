// The order we suggest to someone who wants to start a small business: founders a beginner can learn from first,
// the people who run the big AI companies last. Used on the home page. New files go where they fit; any file
// not listed here comes after the listed ones, oldest first, with "behind the tools" files always at the end.
import type { FileEntry } from './files';

export const READING_ORDER = [
  'maarten-road-exemptions',
  'danny-postma-headshotpro',
  'tony-dinh-typingmind',
  'ben-tossell-bens-bites',
  'sabrina-ramonov-blotato',
  'pieter-levels',
  'yasser-elsaid-chatbase',
  'marc-lou-portfolio',
  'maor-shlomo-base44',
  'hassan-el-mghari',
  'winston-weinberg',
  'matthew-gallagher-medvi',
];

/** One line on why each "Start here" file is a good first read. Only what the file itself shows. */
export const START_HERE: Record<string, string> = {
  'maarten-road-exemptions': 'One person, one real service business, rebuilt without hiring.',
  'danny-postma-headshotpro': 'One simple product that people already wanted to buy.',
  'tony-dinh-typingmind': 'A small paid tool, built alone and launched in days.',
};

export function inReadingOrder(files: FileEntry[]): FileEntry[] {
  const rank = (f: FileEntry) => {
    const i = READING_ORDER.indexOf(f.id);
    return f.data.coverage === 'behind-the-tools' ? 1000 : i === -1 ? 500 : i;
  };
  return [...files].sort((a, b) => rank(a) - rank(b) || a.data.fileNumber - b.data.fileNumber);
}
