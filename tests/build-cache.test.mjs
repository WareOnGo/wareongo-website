import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchInventory } from '../src/lib/fetchInventory.mjs';

test('build reads explicitly bypass both caches and preserve caller headers/cancellation', async t => {
  const init = { headers: { Accept: 'application/json' }, signal: new AbortController().signal };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [] }, { headers: { 'X-Wareongo-Cache': 'bypass', 'X-Wareongo-Listing-Filters': '2' } }));
  await fetchInventory('https://backend.example/warehouses', init, true);
  const sent = fetch.mock.calls[0].arguments[1];
  assert.equal(sent.cache, 'no-store');
  assert.equal(sent.headers.get('Cache-Control'), 'no-cache, no-store');
  assert.equal(sent.headers.get('Accept'), 'application/json');
  assert.equal(sent.signal, init.signal);
  assert.deepEqual(init.headers, { Accept: 'application/json' });
});

test('browser reads retain ordinary caching', async t => {
  const init = { signal: new AbortController().signal };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [] }));
  await fetchInventory('https://backend.example/warehouses', init);
  assert.equal(fetch.mock.calls[0].arguments[1], init);
});

test('an older backend cannot silently ignore the build cache bypass', async t => {
  const stale = Response.json({ data: [{ id: 2027 }] });
  t.mock.method(globalThis, 'fetch', async () => stale);
  await assert.rejects(fetchInventory('https://backend.example/warehouses', {}, true), /Deploy the backend cache-bypass change/);
  assert.equal(stale.bodyUsed, true);
});

test('fresh listing builds reject a backend that acknowledges freshness but cannot apply native filters', async t => {
  const legacy = Response.json({ data: [], pagination: { totalItems: 0 } }, { headers: { 'X-Wareongo-Cache': 'bypass' } });
  t.mock.method(globalThis, 'fetch', async () => legacy);
  await assert.rejects(fetchInventory('https://backend.example/warehouses?pageSize=500', {}, true), /Deploy the backend listing-filter change/);
  assert.equal(legacy.bodyUsed, true);
});

test('fresh listing builds also require multi-select support before publishing the new controls', async t => {
  const legacy = Response.json({ data: [] }, { headers: { 'X-Wareongo-Cache': 'bypass', 'X-Wareongo-Listing-Filters': '1' } });
  t.mock.method(globalThis, 'fetch', async () => legacy);
  await assert.rejects(fetchInventory('https://backend.example/warehouses', {}, true), /Multi-select area and type filtering was not confirmed/);
});

test('capped builds reject backends that would silently ignore maxId', async t => {
  const legacy = Response.json({ data: [] }, { headers: { 'X-Wareongo-Cache': 'bypass', 'X-Wareongo-Listing-Filters': '2' } });
  t.mock.method(globalThis, 'fetch', async () => legacy);
  await assert.rejects(fetchInventory('https://backend.example/warehouses?maxId=2893', {}, true), /maxId/);
  assert.equal(legacy.bodyUsed, true);
});

test('capped builds accept a backend that supports the cutoff', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [] }, {
    headers: { 'X-Wareongo-Cache': 'bypass', 'X-Wareongo-Listing-Filters': '3' },
  }));
  assert.equal((await fetchInventory('https://backend.example/warehouses?maxId=2893', {}, true)).status, 200);
});

test('catalogue walks cannot silently accept a backend that ignores stable ID ordering', async t => {
  for (const version of ['3', '4']) {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [] }, {
      headers: { 'X-Wareongo-Cache': 'bypass', 'X-Wareongo-Listing-Filters': version },
    }));
    const read = fetchInventory('https://backend.example/warehouses?sort=id', {}, true);
    if (version === '3') await assert.rejects(read, /sort=id/);
    else assert.equal((await read).status, 200);
  }
});

test('fresh reads retain bounded retries and the bypass on every attempt', async t => {
  const timer = setTimeout;
  t.mock.method(globalThis, 'setTimeout', callback => timer(callback, 0));
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    attempts++;
    assert.equal(init.headers.get('Cache-Control'), 'no-cache, no-store');
    return attempts < 3 ? new Response('', { status: 503 })
      : Response.json({ data: [] }, { headers: { 'X-Wareongo-Cache': 'bypass' } });
  });
  assert.equal((await fetchInventory('https://backend.example/locations', {}, true)).status, 200);
  assert.equal(attempts, 3);
});

test('fresh inventory waits out a build rate limit and still requires a fresh response', async t => {
  const timer = setTimeout;
  const delays = [];
  t.mock.method(Math, 'random', () => 0);
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => { delays.push(ms); return timer(callback, 0); });
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    attempts++;
    assert.equal(init.headers.get('Cache-Control'), 'no-cache, no-store');
    assert.equal(init.cache, 'no-store');
    return attempts < 5 ? new Response('busy', { status: 429, headers: { 'Retry-After': '30' } })
      : Response.json({ data: [] });
  });
  await assert.rejects(fetchInventory('https://backend.example/warehouses', {}, true), /Deploy the backend cache-bypass change/);
  assert.equal(attempts, 5);
  assert.deepEqual(delays, [30000, 30000, 30000, 40000]);
});

test('permanent HTTP errors remain available to the existing build guards', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  assert.equal((await fetchInventory('https://backend.example/micromarkets', {}, true)).status, 404);
});
