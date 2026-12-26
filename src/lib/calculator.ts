// The automation opportunity calculator's arithmetic (pure, tested). It ranks repeated work by the time it takes and
// gives a range, never a promise: the share that can be automated is an assumption the visitor can change.
export interface Task {
  name: string;
  timesPerWeek: number;
  minutesEach: number;
}
export interface Assumptions {
  /** Share of the time an automation might take over, as percentages. OUR ASSUMPTION, not research. */
  lowPct: number;
  highPct: number;
  /** What an hour is worth to the business, in pounds. */
  hourlyValue: number;
  /** What the software would cost per month, in pounds. */
  toolCost: number;
  /** Hours a month spent checking and fixing the automation. */
  upkeepHours: number;
}
export const DEFAULTS: Assumptions = { lowPct: 20, highPct: 50, hourlyValue: 20, toolCost: 30, upkeepHours: 2 };
export const WEEKS_PER_MONTH = 52 / 12;

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);

export interface Result {
  hoursPerMonth: number;
  /** Hours a month that might be freed, after upkeep. Can be negative: then it isn't worth automating. */
  freed: [number, number];
  /** Value of that time minus the software cost, in pounds a month. */
  net: [number, number];
  /** Tasks by time taken, largest first. */
  ranked: { name: string; hoursPerMonth: number; share: number }[];
}

export function calculate(tasks: Task[], a: Assumptions): Result {
  const rows = tasks.map((t) => ({ name: t.name, hoursPerMonth: (clamp(t.timesPerWeek, 0, 10_000) * clamp(t.minutesEach, 0, 600) * WEEKS_PER_MONTH) / 60 })).filter((r) => r.hoursPerMonth > 0);
  const total = rows.reduce((s, r) => s + r.hoursPerMonth, 0);
  const x = clamp(a.lowPct, 0, 100);
  const y = clamp(a.highPct, 0, 100);
  const freed = [Math.min(x, y), Math.max(x, y)].map((p) => (total ? (total * p) / 100 - clamp(a.upkeepHours, 0, 200) : 0)) as [number, number];
  const net = freed.map((h) => (total ? h * clamp(a.hourlyValue, 0, 1000) - clamp(a.toolCost, 0, 100_000) : 0)) as [number, number];
  return { hoursPerMonth: total, freed, net, ranked: rows.sort((p, q) => q.hoursPerMonth - p.hoursPerMonth).map((r) => ({ ...r, share: r.hoursPerMonth / total })) };
}
