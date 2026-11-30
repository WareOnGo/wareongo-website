// Cloudflare can return 520 for a temporary invalid/empty origin response.
const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 504, 520]);
const DEFAULT_RETRY = { attempts: 3, baseDelay: 500, maxDelay: 5000, jitter: 250 };
const BUILD_RETRY = { attempts: 5, baseDelay: 5000, maxDelay: 60000, jitter: 1000 };

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    let timer;
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reject(signal?.reason ?? new DOMException('Request aborted', 'AbortError'));
    };
    if (signal?.aborted) { abort(); return; }
    timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

function retryDelay(response, attempt, policy) {
  const backoff = Math.min(policy.maxDelay, policy.baseDelay * 2 ** attempt + Math.floor(Math.random() * policy.jitter));
  const header = response?.headers.get('retry-after');
  if (!header) return backoff;
  const seconds = Number(header);
  const requested = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
  // A long server cooldown ends this bounded operation; don't retry sooner
  // than requested or leave a browser/build waiting indefinitely.
  if (requested > policy.maxDelay) return null;
  return Number.isFinite(requested) ? Math.max(backoff, requested) : backoff;
}

/**
 * Retry temporary read failures with backoff and jitter. Builds can opt into
 * five attempts and longer cooldowns; browser reads retain three. Final HTTP
 * responses/errors are preserved so existing 404 handling and build guards
 * still apply. Cancelling pagination also cancels any pending retry.
 * @param {string | URL} url
 * @param {RequestInit} [init]
 * @param {{ build?: boolean }} [options]
 * @returns {Promise<Response>}
 */
export async function fetchRead(url, init = {}, { build = false } = {}) {
  const method = (init.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return fetch(url, init);
  const policy = build ? BUILD_RETRY : DEFAULT_RETRY;
  for (let attempt = 0; attempt < policy.attempts; attempt++) {
    init.signal?.throwIfAborted();
    let response;
    try {
      response = await fetch(url, init);
    } catch (error) {
      if (init.signal?.aborted || !(error instanceof TypeError) || attempt === policy.attempts - 1) throw error;
      await pause(retryDelay(null, attempt, policy), init.signal);
      continue;
    }
    if (!TRANSIENT_STATUS.has(response.status)) return response;
    const delay = attempt === policy.attempts - 1 ? null : retryDelay(response, attempt, policy);
    if (build && response.status === 429) {
      const endpoint = new URL(url);
      console.warn('[fetchRead] Build API rate limit', {
        endpoint: `${endpoint.origin}${endpoint.pathname}`,
        attempt: attempt + 1,
        retryAfter: response.headers.get('retry-after'),
        server: response.headers.get('server'),
        requestId: response.headers.get('cf-ray'),
        retryInMs: delay,
      });
    }
    if (delay === null) return response;
    // Release the failed response's socket before making another request.
    await response.body?.cancel().catch(() => {});
    await pause(delay, init.signal);
  }
}
