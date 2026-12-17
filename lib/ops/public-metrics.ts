// The figures /sponsor/ shows, as exact numbers or "early" (never rounded up, padded or estimated).
export const THRESHOLDS = { subscribers: 100, pageviews30d: 1000 } as const;

export type Metric = { value: number; asOf: string } | { early: true; asOf: string } | { unavailable: true };

export function present(value: number | null, threshold: number, asOf: string): Metric {
  if (value == null || !Number.isFinite(value)) return { unavailable: true };
  return value >= threshold ? { value: Math.floor(value), asOf } : { early: true, asOf };
}
