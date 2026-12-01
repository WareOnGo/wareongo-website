import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { locationTypeCombos } from '../scripts/lib/locations.mjs';

const bundled = await build({
  stdin: { contents: `export * from './src/loaders/locationLoader.ts';
    export { createLocationListingSeed } from './src/lib/locationListingSeed.ts';`, resolveDir: process.cwd() },
  bundle: true, write: false,
  platform: 'node', format: 'esm', drop: ['console'],
  define: { '__DEV_SERVER__': 'true', 'import.meta.env': JSON.stringify({ SSR: false, VITE_API_BASE_URL: 'https://fixture.invalid' }) },
});
let run = 0;
const freshLoader = () => import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text + `\n// run ${run++}`).toString('base64'));
const row = (id, city, warehouseType, size = 10000) => ({ id, city, state: 'Karnataka', warehouseType,
  address: `Warehouse ${id}`, totalSpaceSqft: [size], photos: [], micromarket: ['Nelamangala'] });

function mockInventory(t, inventory, filtered, markets = [], locations = { cities: [], states: [] }) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    requests.push(url);
    if (url.pathname === '/micromarkets') return Response.json({ data: markets });
    if (url.pathname === '/locations') return Response.json({ data: locations });
    if (url.pathname === '/warehouses') {
      const data = url.searchParams.has('locationMatch') ? filtered : inventory;
      return Response.json({ data, pagination: { currentPage: 1, pageSize: Number(url.searchParams.get('pageSize')), totalPages: 1, totalItems: data.length } });
    }
    return new Response('{}', { status: 404 });
  });
  return requests;
}

test('micromarket grids, counts and size summaries include border listings from the overview membership', async t => {
  const inventory = [row(1, ' Bangalore ', 'PEB'), row(2, 'Bengaluru', 'PEB'), row(3, 'Bengaluru', 'PEB'),
    row(4, 'Bengaluru', 'RCC'), row(5, 'Bengaluru', 'RCC'), row(6, 'Bengaluru Rural', 'PEB', 999000),
    { ...row(7, 'Hosur', 'PEB'), state: 'Tamil Nadu' }, row(8, '', 'PEB'),
    { ...row(9, 'Bengaluru', 'RCC'), micromarket: ['Other Market'] }];
  const requests = mockInventory(t, inventory, inventory.slice(0, 8).reverse(), [{ name: 'Nelamangala', slug: 'nelamangala',
    parentCity: 'Bengaluru', citySlug: 'bengaluru', parentState: 'Karnataka', stateSlug: 'karnataka',
    hasPage: true, listings: 8, listingIds: [1, 2, 3, 4, 5, 6, 7, 8], peers: [] }]);
  const loader = await freshLoader();
  const overview = await loader.micromarketOverviewLoader({ params: { state: 'karnataka', city: 'bengaluru', micromarket: 'nelamangala' } });
  assert.equal(overview.warehouses.length, 8);
  assert.deepEqual(overview.typeCounts, { PEB: 6, RCC: 2 });
  const grid = await loader.cityTypeListingsLoader({ params: { city: 'bengaluru', type: 'nelamangala' } });
  const pageRequests = requests.filter(url => url.searchParams.has('micromarket'));
  assert.equal(pageRequests.length, 1);
  assert.equal(pageRequests[0].searchParams.get('micromarket'), 'nelamangala');
  assert.equal(pageRequests[0].searchParams.has('city'), false);
  assert.equal(pageRequests[0].searchParams.has('state'), false);
  assert.deepEqual(grid.warehouses.map(w => w.id), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(grid.pagination.totalItems, 8);
  assert.equal(grid.summary.maxSize, 999000);
  assert.deepEqual(grid.typeCounts, { PEB: 6, RCC: 2 });
  const fallback = loader.createLocationListingSeed(overview);
  assert.deepEqual(fallback.warehouses.map(w => w.id), grid.warehouses.map(w => w.id));
  assert.deepEqual(fallback.typeCounts, grid.typeCounts);
  assert.equal(fallback.summary.minSize, grid.summary.minSize);
  assert.equal(fallback.summary.maxSize, grid.summary.maxSize);
  assert.deepEqual(new Set(fallback.summary.cities), new Set(grid.summary.cities));
  assert.ok(grid.overviewFaqs.length > 0);
  assert.deepEqual(grid.overviewFaqs, overview.content.faqs);
  assert.deepEqual(grid.overview.content, overview.content);
  assert.deepEqual(grid.cmsMetadata, {
    seoTitle: overview.content.seoTitle, h1: overview.content.h1, metaDescription: overview.content.metaDescription,
  });
  assert.deepEqual(grid.overview.stats, overview.stats);
  assert.deepEqual(grid.overview.peers, overview.peers);
  assert.deepEqual(grid.overview.editorial, overview.editorial);
  assert.equal(grid.overview.warehouses, undefined, 'editorial data must not duplicate the full inventory');
  assert.equal(grid.overview.coverImages, undefined);
  assert.deepEqual(await loader.micromarketOverviewLoader({ params: { state: 'karnataka', city: 'bengaluru', micromarket: 'nelamangala' } }), overview);
});

test('city and state grids include their complete published editorial data; type pages keep their own scope', async t => {
  const inventory = [row(1, 'Bengaluru', 'PEB'), row(2, 'Bengaluru', 'RCC')];
  const stats = { listings: 2, listingIds: [1, 2], hasPage: true, peers: [], measured: 2,
    construction: [], flooring: [], rent: null, size: null, clearHeight: null, docksMedian: null,
    fireNoc: 0, commercialClu: 0 };
  mockInventory(t, inventory, inventory, [], {
    states: [{ ...stats, kind: 'STATE', slug: 'karnataka', name: 'Karnataka', parentState: null, stateSlug: null }],
    cities: [{ ...stats, kind: 'CITY', slug: 'bengaluru', name: 'Bengaluru', parentState: 'Karnataka', stateSlug: 'karnataka' }],
  });
  const loader = await freshLoader();
  for (const scope of ['city', 'state']) {
    const params = { state: 'karnataka', city: 'bengaluru' };
    const overview = await loader[scope + 'OverviewLoader']({ params });
    const grid = await loader[scope + 'ListingsLoader']({ params });
    assert.deepEqual(grid.overview.content, overview.content, scope);
    assert.deepEqual(grid.cmsMetadata, {
      seoTitle: overview.content.seoTitle, h1: overview.content.h1, metaDescription: overview.content.metaDescription,
    }, scope);
    assert.deepEqual(grid.overview.stats, overview.stats, scope);
    assert.deepEqual(grid.overview.stateOverview, overview.stateOverview, scope);
    assert.equal(grid.overview.warehouses, undefined);
    const typed = await loader[scope + 'TypeListingsLoader']({ params: { ...params, type: 'peb' } });
    assert.equal(typed.overview, undefined, 'general market copy belongs to the base location page');
    assert.equal(typed.cmsMetadata, undefined, 'type pages keep their construction-specific metadata');
  }
});

test('a backend that still requires city fails the micromarket loader instead of publishing a partial grid', async t => {
  const inventory = [row(1, 'Bengaluru', 'PEB'), row(2, 'Bengaluru Rural', 'PEB')];
  const requests = mockInventory(t, inventory, inventory, [{ name: 'Nelamangala', slug: 'nelamangala',
    parentCity: 'Bengaluru', citySlug: 'bengaluru', parentState: 'Karnataka', stateSlug: 'karnataka',
    hasPage: true, listings: 2, listingIds: [1, 2], peers: [] }]);
  const readInventory = globalThis.fetch;
  let rejected = 0;
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    if (url.pathname === '/warehouses' && url.searchParams.has('micromarket')) {
      assert.equal(url.searchParams.has('city'), false);
      rejected++;
      return Response.json({ error: 'city is required with micromarket' }, { status: 400 });
    }
    return readInventory(input);
  });
  const loader = await freshLoader();
  await assert.rejects(loader.cityTypeListingsLoader({ params: { city: 'bengaluru', type: 'nelamangala' } }), /HTTP error.*400/);
  assert.equal(rejected, 1);
  assert.equal(requests.some(url => url.searchParams.has('city')), false, 'no city-scoped fallback');
});

test('published city and state metadata survives the editorial inventory threshold', async t => {
  const inventory = [row(1, 'Bengaluru', 'PEB')];
  const stats = { listings: 1, listingIds: [1], hasPage: false, peers: [], measured: 1,
    construction: [], flooring: [], rent: null, size: null, clearHeight: null, docksMedian: null,
    fireNoc: 0, commercialClu: 0 };
  mockInventory(t, inventory, inventory, [], {
    states: [{ ...stats, kind: 'STATE', slug: 'karnataka', name: 'Karnataka', parentState: null, stateSlug: null }],
    cities: [{ ...stats, kind: 'CITY', slug: 'bengaluru', name: 'Bengaluru', parentState: 'Karnataka', stateSlug: 'karnataka' }],
  });
  const loader = await freshLoader();
  for (const scope of ['city', 'state']) {
    const grid = await loader[scope + 'ListingsLoader']({ params: { state: 'karnataka', city: 'bengaluru' } });
    assert.equal(grid.overviewPath, undefined);
    assert.equal(grid.overview, undefined);
    assert.deepEqual(Object.keys(grid.cmsMetadata).sort(), ['h1', 'metaDescription', 'seoTitle']);
    for (const value of Object.values(grid.cmsMetadata)) assert.ok(typeof value === 'string' && value.trim());
  }
});

test('type links and static routes include hybrid stock and normalized location whitespace', async t => {
  const inventory = [row(1, 'New\u00a0\u00a0Town', 'PEB + RCC')];
  mockInventory(t, inventory, inventory);
  const loader = await freshLoader();
  const grid = await loader.cityListingsLoader({ params: { city: 'new-town' } });
  assert.deepEqual(grid.typeCounts, { PEB: 1, RCC: 1 });
  assert.equal(grid.overview, undefined, 'a place with no published overview keeps its listing grid');
  assert.equal(grid.cmsMetadata, undefined, 'unpublished locations use generated metadata');
  assert.deepEqual(await loader.cityTypeStaticPaths(), ['/listings/city/new-town/peb', '/listings/city/new-town/rcc']);
  const typed = await loader.cityTypeListingsLoader({ params: { city: 'new-town', type: 'peb' } });
  assert.equal(typed.pagination.totalItems, 1);
});

test('sitemap type routes follow the same hybrid and whitespace matching as the API', () => {
  assert.deepEqual(locationTypeCombos([row(1, 'New\u00a0\u00a0Town', 'PEB + RCC')], 'city')
    .map(combo => [combo.location.slug, combo.warehouseType, combo.count]), [['new-town', 'PEB', 1], ['new-town', 'RCC', 1]]);
});
