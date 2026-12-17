import { env, requireEnv } from './env.js';
import { fetchWithRetry } from './retry.js';

const API = 'https://api.sendgrid.com/v3';
const BATCH_SIZE = 900; // SendGrid allows up to 1000 personalizations per request

const headers = () => ({
  Authorization: `Bearer ${requireEnv('SENDGRID_API_KEY').SENDGRID_API_KEY}`,
  'Content-Type': 'application/json',
});

export const unsubscribeGroupId = (): number | undefined => {
  const raw = env('SENDGRID_UNSUBSCRIBE_GROUP_ID');
  return raw ? Number(raw) : undefined;
};

const from = () => ({
  email: env('SENDGRID_FROM_EMAIL') || 'info@aifounderfiles.com',
  name: env('SENDGRID_FROM_NAME') || 'AI Founder Files',
});

/** Adds/updates a Marketing Contact. SendGrid processes this asynchronously and returns a job id. */
export async function upsertContact(email: string): Promise<string> {
  const listId = env('SENDGRID_LIST_ID');
  const res = await fetchWithRetry(`${API}/marketing/contacts`, {
    method: 'PUT',
    headers: headers(),
    body: JSON.stringify({ list_ids: listId ? [listId] : undefined, contacts: [{ email }] }),
  });
  if (!res.ok) throw new Error(`SendGrid contacts error ${res.status}: ${await res.text()}`);
  return ((await res.json()) as { job_id: string }).job_id;
}

/** Re-subscribing must lift an earlier unsubscribe, or SendGrid will keep suppressing the address. */
export async function removeUnsubscribe(email: string): Promise<void> {
  const group = unsubscribeGroupId();
  if (!group) return;
  const res = await fetchWithRetry(`${API}/asm/groups/${group}/suppressions/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers: headers(),
  });
  if (!res.ok && res.status !== 404) throw new Error(`SendGrid suppression error ${res.status}: ${await res.text()}`);
}

/** Adds an address to the unsubscribe group, so SendGrid never emails it again. */
export async function addUnsubscribe(email: string): Promise<void> {
  const group = unsubscribeGroupId();
  if (!group) return;
  const res = await fetchWithRetry(`${API}/asm/groups/${group}/suppressions`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ recipient_emails: [email] }),
  });
  if (!res.ok) throw new Error(`SendGrid suppression error ${res.status}: ${await res.text()}`);
}

/** Erases a Marketing Contact (used when a subscriber is deleted). A contact that isn't there is fine. */
export async function deleteContact(email: string): Promise<void> {
  const found = await fetchWithRetry(`${API}/marketing/contacts/search/emails`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ emails: [email] }),
  });
  if (found.status === 404) return;
  if (!found.ok) throw new Error(`SendGrid contact lookup error ${found.status}: ${await found.text()}`);
  const result = ((await found.json()) as { result?: Record<string, { contact?: { id: string } }> }).result ?? {};
  const id = result[email]?.contact?.id ?? Object.values(result)[0]?.contact?.id;
  if (!id) return;
  const del = await fetchWithRetry(`${API}/marketing/contacts?ids=${encodeURIComponent(id)}`, { method: 'DELETE', headers: headers() });
  if (!del.ok) throw new Error(`SendGrid contact delete error ${del.status}: ${await del.text()}`);
}

export interface Message {
  subject: string;
  html: string;
  text: string;
  categories?: string[];
}

/** Sends one message per recipient (each in its own personalization, so no one sees other addresses). */
export type UnsubscribeMode = 'required' | 'if-configured' | 'none';

/** Each recipient's signed preferences link (see lib/newsletter/tokens.ts). Missing → the generic page. */
export type PrefsFor = (email: string) => string | undefined;
const PREFS_TAG = '-aiff_prefs_url-';

export async function sendBatch(recipients: string[], message: Message, opts: { unsubscribe: UnsubscribeMode; prefsFor?: PrefsFor }): Promise<string> {
  const usesPrefs = message.html.includes(PREFS_TAG) || message.text.includes(PREFS_TAG);
  const prefs = (email: string) => (usesPrefs ? { substitutions: { [PREFS_TAG]: opts.prefsFor?.(email) ?? `${env('SITE_URL') || 'https://aifounderfiles.com'}/preferences/` } } : {});
  const group = opts.unsubscribe === 'none' ? undefined : unsubscribeGroupId();
  if (opts.unsubscribe === 'required' && !group) throw new Error('SENDGRID_UNSUBSCRIBE_GROUP_ID is required for newsletter sends');
  const res = await fetchWithRetry(`${API}/mail/send`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      personalizations: recipients.map((email) => ({ to: [{ email }], ...prefs(email) })),
      from: from(),
      subject: message.subject,
      content: [
        { type: 'text/plain', value: message.text },
        { type: 'text/html', value: message.html },
      ],
      ...(message.categories ? { categories: message.categories } : {}),
      ...(group ? { asm: { group_id: group } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`SendGrid mail/send error ${res.status}: ${await res.text()}`);
  return res.headers.get('x-message-id') ?? '';
}

export async function sendInBatches(
  recipients: string[],
  message: Message,
  onBatch?: (sentSoFar: number, messageId: string) => Promise<void> | void,
  prefsFor?: PrefsFor,
): Promise<{ sent: number; lastMessageId: string }> {
  let sent = 0;
  let lastMessageId = '';
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    lastMessageId = (await sendBatch(batch, message, { unsubscribe: 'required', prefsFor })) || lastMessageId;
    sent += batch.length;
    await onBatch?.(sent, lastMessageId);
  }
  return { sent, lastMessageId };
}

/** Plain-text alert to the site owner(s). Never throws: a failed alert must not mask the real result. */
export async function notifyAdmin(subject: string, body: string): Promise<void> {
  const to = env('ADMIN_EMAILS').split(',').map((s) => s.trim()).filter(Boolean);
  if (!to.length || !env('SENDGRID_API_KEY')) {
    console.log(`[notifyAdmin skipped] ${subject}\n${body}`);
    return;
  }
  try {
    await sendBatch(to, { subject: `[AI Founder Files] ${subject}`, html: `<pre style="font:14px/1.5 monospace">${body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`, text: body }, { unsubscribe: 'none' });
  } catch (err) {
    console.error('notifyAdmin failed:', err);
  }
}
