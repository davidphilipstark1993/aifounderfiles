// The Opportunity Finder's advice (pure, tested). It sits on top of calculator.ts, which still does all the sums.
// The weights below are our judgement, and the page says so.
import { calculate, type Assumptions } from './calculator.ts';
import type { Risk, Setup, Steps } from '../data/automation-jobs.ts';

export interface FinderTask {
  name: string;
  timesPerWeek: number;
  minutesEach: number;
  steps: Steps;
  risk: Risk;
  setup: Setup;
}
export type Verdict = 'start' | 'check' | 'assist' | 'unclear' | 'small';
export const VERDICTS: Record<Verdict, { label: string; why: string }> = {
  start: { label: 'Good first job', why: 'It follows the same steps and mistakes are easy to put right.' },
  check: { label: 'Worth trying, with a person checking', why: 'AI can do part of it, but someone should look before it goes out.' },
  assist: { label: 'Let AI prepare it, but you decide', why: 'A mistake here could do real harm, so don’t let it run alone.' },
  unclear: { label: 'Write down the steps first', why: 'It’s different each time, so there isn’t a routine to automate yet.' },
  small: { label: 'Leave it for now', why: 'It takes less than an hour a month, so setting it up may cost more than it saves.' },
};
const WEIGHT: Record<Verdict, number> = { start: 1, check: 0.7, assist: 0.4, unclear: 0.3, small: 0.01 };
const SETUP_WEIGHT: Record<Setup, number> = { Easy: 1, Medium: 0.85, Harder: 0.6 };

export function verdictFor(hoursPerMonth: number, steps: Steps, risk: Risk): Verdict {
  if (hoursPerMonth < 1) return 'small';
  if (risk === 'high') return 'assist';
  if (steps === 'different') return 'unclear';
  return steps === 'same' && risk === 'low' ? 'start' : 'check';
}

export type Advised<T> = T & { hoursPerMonth: number; /** Hours a month this job might free, BEFORE checking time. */ freed: [number, number]; verdict: Verdict };

/** Every job that takes any time, best place to start first. */
export function advise<T extends FinderTask>(tasks: T[], a: Assumptions): Advised<T>[] {
  return tasks
    .map((t) => {
      // Checking time is shared across all the jobs, so it comes off the total and not off each one.
      const r = calculate([t], { ...a, upkeepHours: 0 });
      return { ...t, hoursPerMonth: r.hoursPerMonth, freed: r.freed, verdict: verdictFor(r.hoursPerMonth, t.steps, t.risk) };
    })
    .filter((t) => t.hoursPerMonth > 0)
    .sort((p, q) => score(q) - score(p));
}
const score = (t: { hoursPerMonth: number; verdict: Verdict; setup: Setup }) => t.hoursPerMonth * WEIGHT[t.verdict] * SETUP_WEIGHT[t.setup];

export type NextStep = 'wait' | 'diy' | 'audit' | 'build';
/** What to do next. It says to wait when the sums don't work, and to do it yourself when that's realistic. */
export function nextStep(jobs: Advised<FinderTask>[], netHigh: number): NextStep {
  const worth = jobs.filter((j) => j.verdict === 'start' || j.verdict === 'check');
  if (netHigh <= 0 || !jobs.some((j) => j.verdict !== 'small')) return 'wait';
  if (!worth.length) return 'audit';
  if (worth[0].setup === 'Easy') return 'diy';
  return worth.length > 2 ? 'audit' : 'build';
}
