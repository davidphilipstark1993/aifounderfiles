import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { gitDates } from '../scripts/lib/git-dates.mjs';

test('git dates: real commit dates, recovered from a shallow clone, and never guessed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-git-'));
  try {
    const origin = path.join(root, 'origin');
    fs.mkdirSync(origin);
    const git = (cwd: string, args: string[], date = '2026-01-01T00:00:00Z') =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'ignore', env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } });
    git(origin, ['init', '-q']);
    for (const [file, date] of [['old', '2026-01-05T00:00:00Z'], ['mid', '2026-02-05T00:00:00Z'], ['new', '2026-03-05T00:00:00Z']]) {
      fs.writeFileSync(path.join(origin, file), file);
      git(origin, ['add', '.'], date);
      git(origin, ['commit', '-qm', file], date);
    }
    const day = (m: Map<string, Date>, f: string) => m.get(f)?.toISOString().slice(0, 10);
    const clone = (name: string) => {
      git(root, ['clone', '-q', '--depth=2', `file://${origin}`, name]);
      return path.join(root, name);
    };

    const offline = gitDates(['old', 'new'], { cwd: clone('a'), remote: `file://${root}/nowhere` });
    assert.equal(day(offline, 'old'), undefined);
    assert.equal(day(offline, 'new'), '2026-03-05');

    const deepened = gitDates(['old', 'new', 'missing'], { cwd: clone('b'), remote: `file://${origin}` });
    assert.equal(day(deepened, 'old'), '2026-01-05');
    assert.equal(day(deepened, 'new'), '2026-03-05');
    assert.equal(deepened.has('missing'), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
