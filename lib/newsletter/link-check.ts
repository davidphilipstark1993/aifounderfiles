import { fetchWithRetry } from './retry.js';

/** HEAD (falling back to GET) a URL and report whether it answers 200. Redirects are followed. */
export async function isLive(url: string, fetchImpl: typeof fetch = fetchWithRetry): Promise<{ ok: boolean; status: number }> {
  try {
    let res = await fetchImpl(url, { method: 'HEAD', redirect: 'follow' });
    if (res.status === 405 || res.status === 403) res = await fetchImpl(url, { method: 'GET', redirect: 'follow' });
    return { ok: res.status === 200, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
