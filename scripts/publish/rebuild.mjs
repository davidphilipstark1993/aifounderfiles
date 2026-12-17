// Daily rebuild (several times a day, because GitHub cron runs hours late):
//  1. compute the public set from the repo and compare it with the live /public-set.json;
//  2. if they differ, ask Vercel to deploy (VERCEL_DEPLOY_HOOK_URL), and wait until the live set matches;
//  3. for URLs that are new, resubmit the sitemap to Search Console and ping IndexNow (Bing, Yandex...).
// No-op when nothing changed. Raises an ops-alert if the deploy doesn't go live within 15 minutes.
import fs from 'node:fs';
import { loadContent } from '../lib/content.mjs';
import { publicSet, urlsOf } from './public-set.mjs';
import { raiseAlert, resolveAlert } from '../lib/alert.mjs';
import { submitSitemap } from '../gsc/submit-sitemap.mjs';

const SITE = (process.env.SITE_URL || 'https://aifounderfiles.com').replace(/\/$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function liveSet() {
  try {
    const res = await fetch(`${SITE}/public-set.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20_000), headers: { 'Cache-Control': 'no-cache' } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function indexNow(urls, { fetchImpl = fetch, key = fs.readFileSync('public/indexnow-key.txt', 'utf8').trim() } = {}) {
  if (!urls.length) return 0;
  const res = await fetchImpl('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).hostname, key, keyLocation: `${SITE}/indexnow-key.txt`, urlList: urls.map((u) => `${SITE}${u}`) }),
    signal: AbortSignal.timeout(20_000),
  });
  if (![200, 202].includes(res.status)) throw new Error(`IndexNow answered ${res.status}`);
  return urls.length;
}

async function main() {
  const wanted = publicSet(loadContent());
  const live = await liveSet();
  if (live?.hash === wanted.hash) {
    console.log(`Public set unchanged (${wanted.entries.length} entries): no deploy needed.`);
    return;
  }
  console.log(live ? 'Public set changed since the live build.' : 'Live /public-set.json unavailable: deploying to be safe.');
  const hook = process.env.VERCEL_DEPLOY_HOOK_URL;
  if (!hook) return console.log('::notice::VERCEL_DEPLOY_HOOK_URL is not set, so no rebuild was triggered.');
  const res = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Deploy hook answered ${res.status}`);
  console.log('Deploy requested; waiting for it to go live...');

  let now = null;
  for (let i = 0; i < 30; i++) {
    await sleep(30_000);
    now = await liveSet();
    if (now?.hash === wanted.hash) break;
  }
  if (now?.hash !== wanted.hash) {
    await raiseAlert({ key: 'daily-rebuild', title: 'Scheduled deploy did not go live', body: 'The deploy hook was called but /public-set.json still differs after 15 minutes. Check the latest Vercel deployment (GitHub → Deployments).' });
    process.exitCode = 1;
    return;
  }
  await resolveAlert({ key: 'daily-rebuild', body: 'A scheduled deploy went live.' });
  const before = new Set(live ? urlsOf(live) : []);
  const added = urlsOf(wanted).filter((u) => !before.has(u));
  console.log(`Live. New URLs: ${added.length ? added.join(', ') : 'none'}`);
  if (added.length) {
    try {
      await submitSitemap();
    } catch (err) {
      console.log(`::warning::Sitemap submit failed: ${err.message}`);
    }
    try {
      console.log(`IndexNow: ${await indexNow(added)} URL(s) submitted.`);
    } catch (err) {
      console.log(`::warning::IndexNow failed: ${err.message}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
