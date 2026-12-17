// Preload for tests/newsletter-send.test.ts: replaces fetch so the real send script runs with no network.
// Answers Supabase REST, SendGrid and link checks, and appends every request to $MOCK_LOG (one JSON per line).
import fs from 'node:fs';

const issue = {
  id: '11111111-1111-4111-8111-111111111111',
  issue_number: 7,
  title: 'Mock issue',
  note: 'Read it online: https://site.test/files/mock-file/',
  pdf_path: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/file-007-mock-file.pdf',
  pdf_name: 'file-007-mock-file.pdf',
  status: 'approved',
  recipient_count: 0,
  sent_count: 0,
  sendgrid_message_id: null,
  error: null,
  created_at: new Date().toISOString(),
  approved_at: new Date().toISOString(),
  sent_at: null,
};

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = (init.method ?? (typeof input === 'string' ? 'GET' : input.method) ?? 'GET').toUpperCase();
  const body = typeof init.body === 'string' ? init.body : null;
  fs.appendFileSync(process.env.MOCK_LOG, `${JSON.stringify({ method, host: url.host, path: url.pathname, body })}\n`);
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.host === 'api.sendgrid.com') return new Response(null, { status: 202, headers: { 'X-Message-Id': 'mock' } });
  if (url.host === 'api.github.com') return json(method === 'GET' ? [] : { html_url: 'https://github.test/1' }, method === 'GET' ? 200 : 201);
  if (url.pathname === '/rest/v1/newsletter_issues' && method === 'GET') return json([issue]);
  if (url.pathname.startsWith('/rest/v1/')) return json([]);
  if (url.host === 'site.test') return new Response(null, { status: Number(process.env.MOCK_PAGE_STATUS || 200) });
  return new Response(null, { status: 200 }); // the PDF in storage
};
