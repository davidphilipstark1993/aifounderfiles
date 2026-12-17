import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFetchWithRetry } from '../lib/newsletter/retry.ts';

const noSleep = async () => {};
const netErr = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: { code } });

test('retries a GET after a network error, then succeeds', async () => {
  let calls = 0;
  const f = makeFetchWithRetry({ sleep: noSleep, fetchImpl: (async () => (++calls < 3 ? Promise.reject(netErr('ECONNRESET')) : new Response('ok'))) as typeof fetch });
  const res = await f('https://x.test/', { method: 'GET' });
  assert.equal(await res.text(), 'ok');
  assert.equal(calls, 3);
});

test('a POST that may have reached the server is NOT retried (no double email)', async () => {
  let calls = 0;
  const f = makeFetchWithRetry({ sleep: noSleep, fetchImpl: (async () => { calls++; throw netErr('ECONNRESET'); }) as typeof fetch });
  await assert.rejects(f('https://x.test/', { method: 'POST', body: '{}' }));
  assert.equal(calls, 1);
});

test('a POST whose host could not be resolved is retried (it was never sent)', async () => {
  let calls = 0;
  const f = makeFetchWithRetry({ retries: 2, sleep: noSleep, fetchImpl: (async () => { calls++; throw netErr('ENOTFOUND'); }) as typeof fetch });
  await assert.rejects(f('https://x.test/', { method: 'POST' }));
  assert.equal(calls, 3);
});

test('a POST 500 is returned, not retried; a 429 is retried', async () => {
  let calls = 0;
  const f500 = makeFetchWithRetry({ sleep: noSleep, fetchImpl: (async () => { calls++; return new Response('', { status: 500 }); }) as typeof fetch });
  assert.equal((await f500('https://x.test/', { method: 'POST' })).status, 500);
  assert.equal(calls, 1);
  calls = 0;
  const f429 = makeFetchWithRetry({ sleep: noSleep, fetchImpl: (async () => (++calls < 2 ? new Response('', { status: 429 }) : new Response('', { status: 202 }))) as typeof fetch });
  assert.equal((await f429('https://x.test/', { method: 'POST' })).status, 202);
});

test('a GET 503 is retried up to the limit', async () => {
  let calls = 0;
  const f = makeFetchWithRetry({ retries: 2, sleep: noSleep, fetchImpl: (async () => { calls++; return new Response('', { status: 503 }); }) as typeof fetch });
  assert.equal((await f('https://x.test/')).status, 503);
  assert.equal(calls, 3);
});
