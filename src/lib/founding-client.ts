// The Founding Client offer. Copy and the spot numbers live in src/data/services.json ("foundingClient").
// spotsTaken is updated BY HAND when a client takes a spot. Never show a number that isn't worked out from it.
import { SERVICES } from './services';

export const AUDIT_PATH = '/services/ai-time-audit/';
export const FOUNDING = SERVICES.foundingClient;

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
