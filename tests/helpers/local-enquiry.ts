// Points Supabase and SendGrid at an in-memory database and a list, so /api/enquiry/ can be run end to end with nothing real touched.
import type { migratedDb } from './pg.ts';

export function stubEnquiryServices(h: Awaited<ReturnType<typeof migratedDb>>) {
  const mails: { subject: string; text: string }[] = [];
  Object.assign(process.env, { SUPABASE_URL: 'https://mock.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'service-role-test', SENDGRID_API_KEY: 'SG.test', SENDGRID_FROM_EMAIL: 'from@example.test', SENDGRID_FROM_NAME: 'Test', ADMIN_EMAILS: 'admin@example.test' });
  const real = globalThis.fetch;
  const reply = (body: unknown, status = 200) => new Response(status === 202 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = async (input, init) => {
    const req = new Request(input as RequestInfo, init);
    const url = new URL(req.url);
    const text = await req.text();
    if (url.host === 'api.sendgrid.com') {
      const m = JSON.parse(text);
      mails.push({ subject: m.subject ?? m.personalizations[0].subject, text: JSON.stringify(m.content) });
      return reply(null, 202);
    }
    if (url.host !== 'mock.supabase.test') throw new Error(`unexpected request to ${url.host}`);
    const path = url.pathname.replace('/rest/v1/', '');
    if (path === 'flags') return reply([]);
    if (path === 'enquiries' && req.method === 'POST') {
      const e = JSON.parse(text);
      return reply([await h.one('insert into enquiries (type, name, email, company, message) values ($1, $2, $3, $4, $5) returning id', [e.type, e.name, e.email, e.company, e.message])], 201);
    }
    if (path === 'rpc/capture_lead') return reply(await h.rpc('capture_lead', JSON.parse(text)));
    if (path === 'rpc/hit_rate_limit') return reply(true);
    throw new Error(`unexpected Supabase call: ${req.method} ${path}`);
  };
  return { mails, restore: () => (globalThis.fetch = real) };
}
