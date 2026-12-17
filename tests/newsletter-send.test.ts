// §12 verify: the weekly send script's dry-run and test modes against a mocked SendGrid and Supabase (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function run(mode: string, extraEnv: Record<string, string> = {}) {
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aiff-send-')), 'net.log');
  fs.writeFileSync(log, '');
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--import', './tests/helpers/mock-network.mjs', 'scripts/newsletter/weekly-send.ts', `--${mode}`], {
    encoding: 'utf8',
    timeout: 60_000,
    env: {
      PATH: process.env.PATH,
      MOCK_LOG: log,
      SUPABASE_URL: 'https://mock.supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
      SENDGRID_API_KEY: 'SG.test',
      SENDGRID_FROM_EMAIL: 'from@example.test',
      SENDGRID_FROM_NAME: 'Test',
      SENDGRID_UNSUBSCRIBE_GROUP_ID: '123',
      ADMIN_EMAILS: 'admin@example.test',
      SITE_URL: 'https://site.test',
      ...extraEnv,
    },
  });
  const calls = fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) as { method: string; host: string; path: string; body: string | null }[];
  return { ...r, calls };
}

const writes = (calls: { method: string; host: string; path: string }[]) => calls.filter((c) => c.host === 'mock.supabase.test' && c.path.startsWith('/rest/v1/') && c.method !== 'GET' && c.method !== 'HEAD');

test('dry-run: checks links, sends nothing, records nothing', { timeout: 90_000 }, () => {
  const r = run('dry-run');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Dry run: nothing sent or recorded/);
  assert.equal(r.calls.filter((c) => c.host === 'api.sendgrid.com').length, 0);
  assert.deepEqual(writes(r.calls), []);
  assert.ok(r.calls.some((c) => c.host === 'site.test' && c.path === '/files/mock-file/'), 'the Founder File page was link-checked');
});

test('dry-run: a page that is not live blocks the send', { timeout: 90_000 }, () => {
  const r = run('dry-run', { MOCK_PAGE_STATUS: '404' });
  assert.match(r.stdout, /WOULD NOT send/);
  assert.equal(r.calls.filter((c) => c.host === 'api.sendgrid.com').length, 0);
});

test('test: one [TEST] copy to ADMIN_EMAILS only, nothing recorded', { timeout: 90_000 }, () => {
  const r = run('test');
  assert.equal(r.status, 0, r.stderr);
  const mails = r.calls.filter((c) => c.host === 'api.sendgrid.com' && c.path === '/v3/mail/send');
  assert.equal(mails.length, 1);
  const payload = JSON.parse(mails[0].body!);
  const to = payload.personalizations.flatMap((p: { to: { email: string }[] }) => p.to.map((t) => t.email));
  assert.deepEqual(to, ['admin@example.test']);
  assert.match(payload.subject ?? payload.personalizations[0].subject, /^\[TEST\]/);
  assert.deepEqual(writes(r.calls), []);
});
