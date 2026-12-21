// The date a source file last changed in Git, for <lastmod> on pages that have no content date.
// Vercel builds from a shallow clone, where Git credits every older file to the oldest commit it has. So the full
// history is fetched first (the repo is public), and a date that still can't be trusted is dropped, never guessed.
// File mtime is not used: on a fresh clone it is the time of the build, not of the change.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const REMOTE = 'https://github.com/davidphilipstark1993/aifounderfiles.git';
/** @param {string} cwd @param {string[]} args */
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/**
 * @param {string[]} files repo-relative paths
 * @param {{ cwd?: string, remote?: string }} [opts]
 * @returns {Map<string, Date>} files whose last commit date is known
 */
export function gitDates(files, { cwd = process.cwd(), remote = REMOTE } = {}) {
  /** @type {Map<string, Date>} */
  const dates = new Map();
  try {
    const shallow = () => git(cwd, 'rev-parse', '--is-shallow-repository') === 'true';
    if (shallow()) {
      try {
        git(cwd, 'fetch', '--quiet', '--unshallow', '--no-tags', remote, git(cwd, 'rev-parse', 'HEAD'));
      } catch {
        // Offline or refused: carry on with the history there is.
      }
    }
    const boundary = new Set(shallow() ? fs.readFileSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-path', 'shallow'), 'utf8').split('\n') : []);
    for (const file of files) {
      const [sha, date] = git(cwd, 'log', '-1', '--format=%H %cI', '--', file).split(' ');
      if (date && !boundary.has(sha)) dates.set(file, new Date(date));
    }
  } catch {
    // No Git here.
  }
  const missing = files.filter((f) => !dates.has(f));
  if (missing.length) console.warn(`lastmod: no Git date for ${missing.join(', ')}`);
  return dates;
}
