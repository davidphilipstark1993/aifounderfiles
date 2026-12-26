// The commercial records API for Grok. ?type= one of: leads, lead-events, suppressions, agreements, subscriptions,
// affiliates, packages, deals, ads, summaries. Fields and rules: lib/ops/records.ts and docs/GROK-HANDOVER.md.
//   GET   /api/ops/records/?type=leads&stage=qualified&limit=50   list (leads also take &due=1 for follow-ups due)
//   POST  /api/ops/records/?type=leads {…fields}                   create
//   PATCH /api/ops/records/?type=leads {id, …fields}               update
//   POST  /api/ops/records/?action=send-agreement {id, days?}      make the private acceptance link
//   POST  /api/ops/records/?action=erase-lead {id}                 right to erasure
import { agreementUrl } from '../../lib/billing/agreement.js';
import { opsRoute, reply } from '../../lib/ops/auth.js';
import { ACTION_SCOPE, RESOURCES, listRecords, runAction, saveRecord } from '../../lib/ops/records.js';

const typeOf = (request: Request) => new URL(request.url).searchParams.get('type') ?? '';
const known = (t: string) => Object.hasOwn(RESOURCES, t);
const unknownType = () => reply({ ok: false, error: `type must be one of ${Object.keys(RESOURCES).join(', ')}` }, 400);
const body = async (request: Request) => {
  const b = await request.json().catch(() => null);
  return (b && typeof b === 'object' && !Array.isArray(b) ? b : {}) as Record<string, unknown>;
};

export async function GET(request: Request): Promise<Response> {
  const type = typeOf(request);
  if (!known(type)) return unknownType();
  return opsRoute(`/api/ops/records/${type}`, RESOURCES[type].read, ({ supabase }) => listRecords(supabase, type, new URL(request.url).searchParams))(request);
}

const write = (creating: boolean) => async (request: Request): Promise<Response> => {
  const type = typeOf(request);
  if (!known(type)) return unknownType();
  const scope = RESOURCES[type].write;
  if (!scope) return reply({ ok: false, error: `${type} are read-only` }, 405);
  return opsRoute(`/api/ops/records/${type}`, scope, async ({ supabase }) => saveRecord(supabase, type, await body(request), creating))(request);
};

export async function POST(request: Request): Promise<Response> {
  const action = new URL(request.url).searchParams.get('action');
  if (!action) return write(true)(request);
  if (!Object.hasOwn(ACTION_SCOPE, action)) return reply({ ok: false, error: `action must be one of ${Object.keys(ACTION_SCOPE).join(', ')}` }, 400);
  return opsRoute(`/api/ops/records/${action}`, ACTION_SCOPE[action], async ({ supabase }) => {
    const b = await body(request);
    return runAction(supabase, action, String(b.id ?? ''), b.days, agreementUrl);
  })(request);
}
export const PATCH = write(false);
