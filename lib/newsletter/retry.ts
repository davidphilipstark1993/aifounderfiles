// fetch with retries and exponential backoff, for Supabase and SendGrid calls.
// It only retries when a repeat cannot cause a duplicate:
//  - the request never reached the server (DNS failure, connection refused or reset before sending),
//  - the server said "too many requests" (429: nothing was done),
//  - a read (GET/HEAD) got a 502/503/504 or a network error.
// A POST that reached the server and failed with a 5xx is NOT retried, so an email is never sent twice.

const NOT_SENT_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT', 'ENETUNREACH', 'EHOSTUNREACH']);
const RETRY_STATUS_READ = new Set([502, 503, 504]);

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  fetchImpl?: typeof fetch;
}

const errorCode = (err: unknown): string | undefined => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.cause?.code ?? e?.code;
};

export function makeFetchWithRetry(opts: RetryOptions = {}): typeof fetch {
  const { retries = 3, baseDelayMs = 1000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), fetchImpl } = opts;
  return async (input, init) => {
    const doFetch = fetchImpl ?? globalThis.fetch;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const isRead = method === 'GET' || method === 'HEAD';
    for (let attempt = 0; ; attempt++) {
      const wait = baseDelayMs * 2 ** attempt;
      try {
        const res = await doFetch(input, init);
        const retryable = res.status === 429 || (isRead && RETRY_STATUS_READ.has(res.status));
        if (!retryable || attempt >= retries) return res;
        const after = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 10_000) : wait);
      } catch (err) {
        const notSent = NOT_SENT_CODES.has(errorCode(err) ?? '');
        if (attempt >= retries || !(notSent || isRead)) throw err;
        await sleep(wait);
      }
    }
  };
}

export const fetchWithRetry = makeFetchWithRetry();
