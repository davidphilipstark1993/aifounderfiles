// The Opportunity Finder's advice and its job list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calculate, DEFAULTS } from '../src/lib/calculator.ts';
import { advise, nextStep, verdictFor, type FinderTask } from '../src/lib/finder.ts';
import { JOBS, KINDS } from '../src/data/automation-jobs.ts';

const task = (o: Partial<FinderTask> = {}): FinderTask => ({ name: 'a', timesPerWeek: 10, minutesEach: 30, steps: 'same', risk: 'low', setup: 'Easy', ...o });

test('finder: the page opens on the calculator’s five jobs and figures', () => {
  assert.deepEqual(
    JOBS.filter((j) => j.start).map((j) => [j.name, j.times, j.minutes]).sort(),
    [['Answering customer enquiries', 20, 6], ['Booking and reminding', 15, 4], ['Chasing quotes and invoices', 8, 8], ['Newsletters and social posts', 3, 45], ['Reports and copying data', 3, 40]],
  );
});

test('finder: risky jobs are never called a good first job, and tiny ones are left alone', () => {
  assert.equal(verdictFor(50, 'same', 'high'), 'assist');
  assert.equal(verdictFor(50, 'different', 'low'), 'unclear');
  assert.equal(verdictFor(50, 'mixed', 'low'), 'check');
  assert.equal(verdictFor(50, 'same', 'low'), 'start');
  assert.equal(verdictFor(0.9, 'same', 'low'), 'small');
});

test('finder: each job’s hours add up to the calculator’s total, before checking time', () => {
  const tasks = JOBS.map((j) => task({ name: j.name, timesPerWeek: j.times, minutesEach: j.minutes, steps: j.steps, risk: j.risk, setup: j.setup }));
  const total = calculate(tasks, DEFAULTS);
  const jobs = advise(tasks, DEFAULTS);
  for (const i of [0, 1]) assert.ok(Math.abs(jobs.reduce((s, j) => s + j.freed[i], 0) - DEFAULTS.upkeepHours - total.freed[i]) < 0.001);
  assert.equal(advise([task({ timesPerWeek: 0 }), task({ minutesEach: NaN })], DEFAULTS).length, 0);
});

test('finder: order favours time, sameness, low risk and easy setup', () => {
  const order = (...t: FinderTask[]) => advise(t, DEFAULTS).map((j) => j.name);
  assert.deepEqual(order(task({ name: 'hard', setup: 'Harder' }), task({ name: 'easy' })), ['easy', 'hard']);
  assert.deepEqual(order(task({ name: 'risky', risk: 'high' }), task({ name: 'safe' })), ['safe', 'risky']);
  assert.deepEqual(order(task({ name: 'short', minutesEach: 5 }), task({ name: 'long' })), ['long', 'short']);
});

test('finder: it says to wait when the sums don’t work, and to do it yourself when that’s realistic', () => {
  const jobs = (...t: FinderTask[]) => advise(t, DEFAULTS);
  assert.equal(nextStep(jobs(task()), -1), 'wait');
  assert.equal(nextStep(jobs(task({ timesPerWeek: 1, minutesEach: 5 })), 100), 'wait');
  assert.equal(nextStep(jobs(task()), 100), 'diy');
  assert.equal(nextStep(jobs(task({ setup: 'Medium' })), 100), 'build');
  assert.equal(nextStep(jobs(task({ setup: 'Medium' }), task({ setup: 'Medium' }), task({ setup: 'Medium' })), 100), 'audit');
  assert.equal(nextStep(jobs(task({ risk: 'high' })), 100), 'audit');
});

test('finder: every job is complete, and names only tools with a published page', () => {
  assert.equal(new Set([...JOBS, ...KINDS].map((j) => j.id)).size, JOBS.length + KINDS.length);
  for (const j of [...JOBS, ...KINDS]) {
    assert.ok(j.workflow.length >= 3 && j.person && j.checkFirst && j.firstTest && j.setupWhy, j.id);
    for (const t of j.tools) assert.match(fs.readFileSync(`src/content/tools/${t}.md`, 'utf8'), /^status: published$/m, `${j.id}: ${t}`);
  }
});
