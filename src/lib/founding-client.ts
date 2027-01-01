// The Founding Client offer. Copy and the spot numbers live in src/data/services.json ("foundingClient").
// spotsTaken and spotsCheckedOn are updated BY HAND. Never show a number that isn't worked out from them.
// A count nobody has checked for SPOTS_MAX_AGE_DAYS is not shown at all.
import { SERVICES } from './services';

export const AUDIT_PATH = '/services/ai-time-audit/';
export const FOUNDING = SERVICES.foundingClient;

export const SPOTS_MAX_AGE_DAYS = 45;

/** "5 of 5 ... spots left, as of 30 December 2026", or null once the count is too old to trust. */
export function spotsLine(checkedOn: string = FOUNDING.spotsCheckedOn, now = new Date(), total?: number, taken?: number): string | null {
  const d = new Date(`${checkedOn}T00:00:00Z`);
  const age = (now.getTime() - d.getTime()) / 86_400_000;
  if (Number.isNaN(age) || age > SPOTS_MAX_AGE_DAYS) return null;
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return `${spotsStatus(total, taken).text}, as of ${date}`;
}

export function spotsStatus(total: number = FOUNDING.spotsTotal, taken: number = FOUNDING.spotsTaken) {
  if (!Number.isInteger(total) || !Number.isInteger(taken) || taken < 0 || taken > total) throw new Error('services.json: foundingClient.spotsTaken must be a whole number from 0 to spotsTotal');
  const remaining = total - taken;
  return {
    remaining,
    text: remaining > 0 ? `${remaining} of ${total} Founding Client spots left` : `All ${total} Founding Client spots are taken`,
    button: remaining > 0 ? FOUNDING.button : 'Join the waiting list',
  };
}

/** The audit form, with a tag that records which page sent the visitor. */
export const auditUrl = (from?: string) => `${AUDIT_PATH}${from ? `?from=${from}` : ''}`;
