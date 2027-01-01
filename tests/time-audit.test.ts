// The Founding Client offer and the free AI time audit form. Fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkEnquiry } from '../lib/ops/enquiry.ts';
import { POST } from '../api/enquiry.ts';
import { FOUNDING, auditUrl, spotsLine, spotsStatus } from '../src/lib/founding-client.ts';
import { SERVICE_TIERS, formatPrice } from '../src/lib/services.ts';
import { migratedDb } from './helpers/pg.ts';
import { stubEnquiryServices } from './helpers/local-enquiry.ts';

const audit = (o: Record<string, unknown> = {}) => ({ type: 'general', form: 'time-audit', name: 'Sam', company: 'Sam Lets', email: 'Sam@example.test', market: 'Ireland', processes: 'Viewings', started: Date.now() - 10_000, page: '/services/ai-time-audit/', from: 'letting-agents', ...o });

test('time audit: each required answer is checked, and short answers are fine', () => {
  const error = (o: Record<string, unknown>) => (checkEnquiry(audit(o)) as any).error;
  assert.ok(checkEnquiry(audit()).ok);
  assert.match(error({ name: '' }), /your name/);
  assert.match(error({ company: ' ' }), /business name/);
  assert.match(error({ email: 'nope' }), /email address/);
  assert.match(error({ market: '' }), /country/);
  assert.match(error({ market: 'Atlantis' }), /country/);
  assert.match(error({ processes: '' }), /admin/);
  assert.deepEqual(checkEnquiry(audit({ website: 'spam' })), { ok: false, spam: true }); // the honeypot
  // Other forms keep their own rules.
  assert.match((checkEnquiry({ ...audit({ form: undefined, market: undefined, processes: undefined }), message: 'Too short' }) as any).error, /20 to 5,000/);
});

test('time audit: the endpoint stores the answers, opens a lead with the country and emails the admins', async () => {
  const h = await migratedDb();
  const { mails, sendgrid, restore } = stubEnquiryServices(h);
  try {
    const post = (body: unknown) => POST(new Request('https://x.test/api/enquiry/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    assert.equal((await post(audit({ market: '' }))).status, 400);
    assert.equal(mails.length, 0);
    assert.deepEqual(await (await post(audit({ site: 'samlets.ie', software: 'Gmail' }))).json(), { ok: true });

    const e = await h.one('select id, type, company, message from enquiries');
    assert.equal(e.type, 'general');
    assert.equal(e.message, 'AI time audit request\n\nCountry: Ireland\nWebsite: https://samlets.ie/\nWhat admin eats most of your time: Viewings\nTools used: Gmail\nCame from: /services/ai-time-audit/?from=letting-agents');
    const lead = await h.one('select email, company, website, source, stage, enquiry_id, qualification from leads');
    assert.deepEqual(lead, { email: 'sam@example.test', company: 'Sam Lets', website: 'https://samlets.ie/', source: 'website:/services/ai-time-audit/?from=letting-agents', stage: 'enquiry', enquiry_id: e.id, qualification: { market: 'Ireland', processes: 'Viewings', software: 'Gmail' } });
    assert.equal(mails.length, 1);
    assert.match(mails[0].subject, /New AI time audit request$/);
    for (const x of ['Sam Lets', 'Country: Ireland', 'Viewings', 'Gmail']) assert.ok(mails[0].text.includes(x), x);

    assert.deepEqual(mails[0].to, ['admin@example.test', 'info@aifounderfiles.com']);
    const notes = async () => (await h.db.query<{ summary: string }>(`select summary from lead_events where kind = 'note' order by at`)).rows.map((r) => r.summary);
    assert.match((await notes())[0], /accepted by SendGrid for 2 address/);

    // info@ still gets it when ADMIN_EMAILS is empty, and a refusal is recorded without losing the enquiry.
    process.env.ADMIN_EMAILS = '';
    sendgrid.status = 401;
    assert.equal((await post(audit())).status, 200);
    assert.deepEqual(mails.pop()!.to, ['info@aifounderfiles.com']);
    assert.match((await notes())[1], /not sent: SendGrid mail\/send error 401/);
    sendgrid.status = 202;

    // A plain contact message is still stored, with no lead and its own subject.
    await post({ type: 'general', name: 'Al', email: 'al@example.test', message: 'There is a typo in file 4, second line.', started: Date.now() - 10_000, page: '/contact/' });
    assert.match(mails[1].subject, /New general enquiry$/);
    assert.equal((await h.one('select count(*)::int n from leads')).n, 1);
  } finally {
    restore();
  }
});

test('Founding Client offer: spots come from the config, prices match the tiers, and no Stripe link is used', () => {
  assert.equal(spotsStatus().remaining, FOUNDING.spotsTotal - FOUNDING.spotsTaken);
  assert.deepEqual(spotsStatus(5, 2), { remaining: 3, text: '3 of 5 Founding Client spots left', button: 'Get my free AI time audit' });
  assert.deepEqual(spotsStatus(5, 5), { remaining: 0, text: 'All 5 Founding Client spots are taken', button: 'Join the waiting list' });
  assert.throws(() => spotsStatus(5, 6));
  assert.throws(() => spotsStatus(5, -1));
  // The count carries the date it was checked, and disappears when it is out of date.
  assert.equal(spotsLine('2027-01-01', new Date('2027-01-20'), 5, 2), '3 of 5 Founding Client spots left, as of 1 January 2027');
  assert.equal(spotsLine('2027-01-01', new Date('2027-03-01'), 5, 2), null);
  const price = (slug: string) => formatPrice(SERVICE_TIERS.find((t) => t.slug === slug)!.price);
  assert.ok(FOUNDING.price.includes(`${price('ai-operations-retainer')} a month`));
  // Nobody has paid the Build or Audit price yet, so the free versions don't quote one as the "normal" price.
  assert.doesNotMatch(JSON.stringify(FOUNDING), /normally/);
  // Letting agents have their own terms, written on their page: the same monthly price, with no minimum term or spots count.
  const letting = fs.readFileSync('src/pages/ai-for-letting-agents.astro', 'utf8').split('---').slice(2).join('---');
  assert.ok(letting.includes(`it’s ${price('ai-operations-retainer')} a month`) && letting.includes('There’s no minimum term'));
  assert.doesNotMatch(letting, /FoundingOffer|3-month|normally £|spots/);
  assert.equal(auditUrl('trades'), '/services/ai-time-audit/?from=trades');
  for (const f of ['components/FoundingOffer.astro', 'pages/ai-for-letting-agents.astro', 'pages/ai-for-trades.astro', 'pages/services/ai-time-audit.astro']) assert.doesNotMatch(fs.readFileSync(`src/${f}`, 'utf8'), /buy\.stripe\.com|checkoutUrl/, f);
});
