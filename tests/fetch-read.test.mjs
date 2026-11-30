import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchRead } from '../src/lib/fetchRead.mjs';

const url = 'https://backend.example/warehouses/299';
function fastBackoff(t) {
  const delays = [];
  const setTimer = globalThis.setTimeout;
  t.mock.method(Math, 'random', () => 0);
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { delays.push(ms); return setTimer(fn, 0); });
  return delays;
}

test('a transient detail failure recovers with increasing backoff and releases failed bodies', async t => {
  const delays = fastBackoff(t);
  const failures = [new Response('busy', { status: 500 }), new Response('busy', { status: 503 })];
  const success = Response.json({ id: 299 });
  const responses = [...failures, success];
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  assert.equal(await fetchRead(url), success);
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(delays, [500, 1000]);
  assert.ok(failures.every(response => response.bodyUsed));
});

test('persistent pool exhaustion returns the final failure after exactly three attempts', async t => {
  fastBackoff(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('pool full', { status: 500 }));
  const response = await fetchRead(url);
  assert.equal(response.status, 500);
  assert.equal(await response.text(), 'pool full');
  assert.equal(fetch.mock.callCount(), 3);
});

test('a Cloudflare 520 on a warehouse detail read recovers with bounded backoff', async t => {
  const delays = fastBackoff(t);
  const failure = new Response('unknown origin error', { status: 520 });
  const success = Response.json({ id: 2661, city: 'Ranchi' });
  const responses = [failure, success];
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  const init = { headers: { 'Cache-Control': 'no-cache' } };
  assert.equal(await fetchRead(url, init), success);
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(delays, [500]);
  assert.ok(failure.bodyUsed);
  assert.ok(fetch.mock.calls.every(call => call.arguments[0] === url && call.arguments[1] === init));
});

test('persistent Cloudflare errors still fail after three attempts', async t => {
  const delays = fastBackoff(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('origin unavailable', { status: 520 }));
  const response = await fetchRead(url);
  assert.equal(response.status, 520);
  assert.equal(await response.text(), 'origin unavailable');
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(delays, [500, 1000]);
});

test('missing warehouses and other permanent failures are never retried', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  for (const status of [400, 401, 403, 404, 422, 501]) {
    fetch.mock.mockImplementation(async () => new Response('', { status }));
    const before = fetch.mock.callCount();
    assert.equal((await fetchRead(url)).status, status);
    assert.equal(fetch.mock.callCount() - before, 1);
  }
});

test('network failures retry but preserve the final exception', async t => {
  const delays = fastBackoff(t);
  const error = new TypeError('fetch failed');
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw error; });
  await assert.rejects(fetchRead(url), value => value === error);
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(delays, [500, 1000]);
});

test('non-network exceptions and aborted fetches are not retried', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  for (const error of [new Error('unexpected'), new DOMException('Aborted', 'AbortError')]) {
    fetch.mock.mockImplementation(async () => { throw error; });
    const before = fetch.mock.callCount();
    await assert.rejects(fetchRead(url), value => value === error);
    assert.equal(fetch.mock.callCount() - before, 1);
  }
});

test('aborting during backoff stops pagination retries immediately', async t => {
  const controller = new AbortController();
  const setTimer = globalThis.setTimeout;
  let timer;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    timer = setTimer(fn, ms);
    queueMicrotask(() => controller.abort());
    return timer;
  });
  t.after(() => clearTimeout(timer));
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  await assert.rejects(fetchRead(url, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('an already cancelled request never reaches the network', async t => {
  const controller = new AbortController(); controller.abort();
  const fetch = t.mock.method(globalThis, 'fetch');
  await assert.rejects(fetchRead(url, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('Retry-After is honoured within the bounded delay', async t => {
  const delays = fastBackoff(t);
  const responses = [new Response('', { status: 429, headers: { 'Retry-After': '2' } }), new Response('ok')];
  t.mock.method(globalThis, 'fetch', async () => responses.shift());
  assert.equal((await fetchRead(url)).status, 200);
  assert.deepEqual(delays, [2000]);
});

test('a long Retry-After returns the response without retrying early', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503, headers: { 'Retry-After': '60' } }));
  assert.equal((await fetchRead(url)).status, 503);
  assert.equal(fetch.mock.callCount(), 1);
});

test('build throttling gets five spaced attempts and preserves the final failure and diagnostic headers', async t => {
  const delays = fastBackoff(t);
  const warnings = t.mock.method(console, 'warn', () => {});
  const failures = [];
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const response = new Response('rate limited', { status: 429, headers: { server: 'cloudflare', 'cf-ray': 'fixture-ray' } });
    failures.push(response);
    return response;
  });
  const response = await fetchRead(`${url}?secret=never-log-this`, { headers: { Authorization: 'never-log-this' } }, { build: true });
  assert.equal(fetch.mock.callCount(), 5);
  assert.deepEqual(delays, [5000, 10000, 20000, 40000]);
  assert.ok(failures.slice(0, -1).every(failure => failure.bodyUsed));
  assert.equal(response, failures.at(-1));
  assert.equal(await response.text(), 'rate limited');
  assert.equal(warnings.mock.callCount(), 5);
  assert.deepEqual(warnings.mock.calls.at(-1).arguments[1], {
    endpoint: url, attempt: 5, retryAfter: null, server: 'cloudflare', requestId: 'fixture-ray', retryInMs: null,
  });
  assert.ok(!JSON.stringify(warnings.mock.calls.map(call => call.arguments)).includes('never-log-this'));
});

test('build reads honour both numeric and date Retry-After values up to one minute', async t => {
  const delays = fastBackoff(t);
  t.mock.method(console, 'warn', () => {});
  const now = Date.parse('2026-12-01T00:00:00Z');
  t.mock.method(Date, 'now', () => now);
  for (const retryAfter of ['60', new Date(now + 60000).toUTCString()]) {
    const failure = new Response('busy', { status: 429, headers: { 'Retry-After': retryAfter } });
    const success = new Response('ok');
    const responses = [failure, success];
    const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift());
    assert.equal(await fetchRead(url, {}, { build: true }), success);
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(failure.bodyUsed, true);
  }
  assert.deepEqual(delays, [60000, 60000]);
});

test('build reads do not retry earlier than a cooldown beyond their budget', async t => {
  const delays = fastBackoff(t);
  t.mock.method(console, 'warn', () => {});
  const response = new Response('busy', { status: 429, headers: { 'Retry-After': '61' } });
  const fetch = t.mock.method(globalThis, 'fetch', async () => response);
  assert.equal(await fetchRead(url, {}, { build: true }), response);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(delays, []);
  assert.equal(await response.text(), 'busy');
});

test('aborting a build cooldown prevents another request', async t => {
  const controller = new AbortController();
  t.mock.method(console, 'warn', () => {});
  const timer = setTimeout;
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => {
    assert.ok(ms >= 5000);
    queueMicrotask(() => controller.abort());
    return timer(callback, ms);
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('busy', { status: 429 }));
  await assert.rejects(fetchRead(url, { signal: controller.signal }, { build: true }), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('build retries still exclude permanent failures and mutations', async t => {
  const delays = fastBackoff(t);
  for (const [status, init] of [[404, {}], [503, { method: 'POST', body: 'enquiry' }]]) {
    const response = new Response('failure', { status });
    const fetch = t.mock.method(globalThis, 'fetch', async () => response);
    assert.equal(await fetchRead(url, init, { build: true }), response);
    assert.equal(fetch.mock.callCount(), 1);
  }
  assert.deepEqual(delays, []);
});

test('mutation requests are never retried', async t => {
  const init = { method: 'POST', body: 'enquiry' };
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 500 }));
  assert.equal((await fetchRead(url, init)).status, 500);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[1], init);
});
