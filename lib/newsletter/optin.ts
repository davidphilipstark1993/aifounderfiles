// The decisions behind /api/subscribe and /api/confirm, as pure functions (tested in tests/optin.test.ts).

export type SubscriberStatus = 'pending' | 'active' | 'unsubscribed' | 'bounced' | 'complained' | 'suppressed';
export interface ExistingSubscriber {
  id: string;
  status: SubscriberStatus;
  welcome_sent?: boolean;
  confirm_expires_at?: string | null;
  confirm_token_hash?: string | null;
}

export type SubscribePlan =
  /** Already active: change nothing, send nothing (and don't reveal that the address is subscribed). */
  | { action: 'noop' }
  /** New, or coming back after unsubscribing/bouncing: save as pending with a fresh token and email the link. */
  | { action: 'pending'; sendConfirm: true }
  /** Single opt-in (double_opt_in flag off, before migration 006): the old behaviour. */
  | { action: 'active-now' };

export function planSubscribe(existing: ExistingSubscriber | null, doubleOptIn: boolean): SubscribePlan {
  if (!doubleOptIn) return { action: 'active-now' };
  if (existing?.status === 'active') return { action: 'noop' };
  // pending (resend with a new token), unsubscribed, bounced, complained, suppressed, or new: all need a fresh confirmation.
  return { action: 'pending', sendConfirm: true };
}

export type ConfirmPlan = { ok: true; firstTime: boolean } | { ok: false; reason: 'invalid' | 'expired' };

/** A confirm token works once, within 7 days, for a pending row. */
export function planConfirm(row: ExistingSubscriber | null, now = new Date()): ConfirmPlan {
  if (!row || row.status !== 'pending' || !row.confirm_token_hash) return { ok: false, reason: 'invalid' };
  if (!row.confirm_expires_at || new Date(row.confirm_expires_at).getTime() < now.getTime()) return { ok: false, reason: 'expired' };
  return { ok: true, firstTime: !row.welcome_sent };
}

export interface Prefs {
  weekly: boolean;
  digest: boolean;
  offers: boolean;
}
export const DEFAULT_PREFS: Prefs = { weekly: true, digest: false, offers: false };

/** Only the three known booleans are accepted; anything else is ignored. */
export function cleanPrefs(input: unknown): Prefs {
  const x = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return { weekly: x.weekly === true, digest: x.digest === true, offers: x.offers === true };
}
