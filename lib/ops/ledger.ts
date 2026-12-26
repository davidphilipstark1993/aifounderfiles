// Validation for ledger writes through the ops API and the admin Revenue tab (§23). Pure, tested.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CUR_RE = /^[A-Z]{3}$/;
const money = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const url = (v: unknown) => {
  if (v == null || v === '') return null;
  try {
    const u = new URL(String(v));
    return u.protocol === 'https:' ? u.href : undefined;
  } catch {
    return undefined;
  }
};

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export function checkRevenue(b: Record<string, unknown>): Checked<Record<string, unknown>> {
  const stream = text(b.stream, 20);
  const status = text(b.status, 20);
  const gross = money(b.gross);
  const fees = b.fees == null ? 0 : money(b.fees);
  const currency = text(b.currency, 3).toUpperCase() || 'GBP';
  const evidence = url(b.evidence_url);
  if (!DATE_RE.test(text(b.date, 10))) return { ok: false, error: 'date must be YYYY-MM-DD' };
  // 'subscription' is written only by the Stripe webhook, so a hand-typed entry can never pass as recurring revenue.
  if (!['affiliate', 'sponsorship', 'product', 'ads', 'service', 'other'].includes(stream)) return { ok: false, error: 'stream must be affiliate, sponsorship, product, ads, service or other' };
  if (!['expected', 'confirmed', 'paid', 'refunded'].includes(status)) return { ok: false, error: 'status must be expected, confirmed, paid or refunded' };
  if (Number.isNaN(gross) || Number.isNaN(fees) || fees < 0) return { ok: false, error: 'gross and fees must be numbers (fees ≥ 0)' };
  if (!CUR_RE.test(currency)) return { ok: false, error: 'currency must be a 3-letter code' };
  if (!text(b.description, 300)) return { ok: false, error: 'description is required' };
  if (evidence === undefined) return { ok: false, error: 'evidence_url must be an https URL' };
  return {
    ok: true,
    value: { date: text(b.date, 10), stream, source_ref: text(b.source_ref, 120) || null, description: text(b.description, 300), gross, fees, currency, status, evidence_url: evidence, created_by: 'lead' },
  };
}

export function checkCost(b: Record<string, unknown>): Checked<Record<string, unknown>> {
  const category = text(b.category, 20);
  const amount = money(b.amount);
  const currency = text(b.currency, 3).toUpperCase() || 'GBP';
  const recurring = text(b.recurring, 10) || 'none';
  const evidence = url(b.evidence_url);
  if (!DATE_RE.test(text(b.date, 10))) return { ok: false, error: 'date must be YYYY-MM-DD' };
  if (!['domain', 'hosting', 'email', 'tools', 'other'].includes(category)) return { ok: false, error: 'category must be domain, hosting, email, tools or other' };
  if (Number.isNaN(amount) || amount < 0) return { ok: false, error: 'amount must be a number ≥ 0' };
  if (!CUR_RE.test(currency)) return { ok: false, error: 'currency must be a 3-letter code' };
  if (!['none', 'monthly', 'yearly'].includes(recurring)) return { ok: false, error: 'recurring must be none, monthly or yearly' };
  if (!text(b.vendor, 120)) return { ok: false, error: 'vendor is required' };
  if (evidence === undefined) return { ok: false, error: 'evidence_url must be an https URL' };
  return { ok: true, value: { date: text(b.date, 10), category, vendor: text(b.vendor, 120), description: text(b.description, 300) || null, amount, currency, recurring, evidence_url: evidence } };
}

/** Figures copied from an affiliate network's own report, or entered by hand. Never estimated. */
export function checkConversion(b: Record<string, unknown>): Checked<Record<string, unknown>> {
  const orders = b.orders;
  const revenue = money(b.revenue);
  const currency = text(b.currency, 3).toUpperCase();
  const source = text(b.source, 20) || 'network-report';
  if (!DATE_RE.test(text(b.date, 10))) return { ok: false, error: 'date must be YYYY-MM-DD' };
  if (!/^[a-z0-9-]{1,80}$/.test(text(b.slug, 80))) return { ok: false, error: 'slug must match the affiliate registry' };
  if (!text(b.programme, 120)) return { ok: false, error: 'programme is required' };
  if (!Number.isInteger(orders) || (orders as number) < 0) return { ok: false, error: 'orders must be a whole number ≥ 0' };
  if (Number.isNaN(revenue)) return { ok: false, error: 'revenue must be a number' };
  if (!CUR_RE.test(currency)) return { ok: false, error: 'currency must be a 3-letter code' };
  if (!['network-report', 'manual'].includes(source)) return { ok: false, error: "source must be 'network-report' or 'manual'" };
  return { ok: true, value: { date: text(b.date, 10), slug: text(b.slug, 80), programme: text(b.programme, 120), orders, revenue, currency, source, note: text(b.note, 300) || null } };
}
