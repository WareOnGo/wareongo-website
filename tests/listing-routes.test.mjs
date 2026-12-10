import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import {
  HELD_TYPE_PAGES, listingCanonicalPath, typePageParent, hubRedirectTarget,
  listingRedirectTarget, listingRedirect, pageLinkItems,
} from '../src/lib/listingRoutes.mjs';
import { generateListingRouteMap, mergeCityStates } from '../scripts/generate-listing-route-map.mjs';
import { createStaticRouting } from '../scripts/lib/static-routing.mjs';
import { canonicalListingLocation } from '../src/lib/listingLocation.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const redirects = JSON.parse(await fs.readFile(new URL('../src/data/listingHubRedirects.json', import.meta.url), 'utf8'));
const cityStates = JSON.parse(await fs.readFile(new URL('../src/data/listingCityStates.json', import.meta.url), 'utf8'));

// What the 9 Dec 2026 build publishes for the places in the brief's tables.
const pages = Object.fromEntries([
  ['/listings', 124],
  ...['hyderabad', 'bengaluru', 'gurugram', 'kolar', 'rajkot', 'cuttack', 'delhi', 'dadri', 'jamnagar', 'puducherry', 'chandigarh', 'pune', 'mumbai', 'bhiwandi']
    .map(city => [`/listings/city/${city}`, city === 'hyderabad' ? 10 : 2]),
  ...['haryana', 'tamil-nadu', 'madhya-pradesh', 'uttar-pradesh', 'maharashtra', 'karnataka', 'puducherry', 'goa', 'telangana']
    .map(state => [`/listings/state/${state}`, 3]),
  ['/listings/city/delhi/peb', 1], ['/listings/city/delhi/rcc', 1], ['/listings/city/pune/peb', 2],
  ['/listings/city/hosur', 4], ['/listings/city/hosur/peb', 2], ['/listings/city/bhiwandi/dapode', 1],
  ['/listings/state/goa/peb', 1],
]);
const routes = { pages, cityStates };
const target = (url) => {
  const parsed = new URL(url, 'https://wareongo.com');
  return listingRedirectTarget(parsed.pathname, parsed.search, routes, redirects);
};

// Part 3b of the brief, row for row: the URLs that return 404 today.
const DEAD_PAGES = [
  ['/listings/city/dadri/dadri', '/listings/city/dadri'],
  ['/listings/city/hyderabad/cherlapally', '/listings/city/hyderabad'],
  ['/listings/city/bengaluru/indiranagar', '/listings/city/bengaluru'],
  ['/listings/city/gurugram/kherki-dhaula', '/listings/city/gurugram'],
  ['/listings/city/rohtak', '/listings/state/haryana'],
  ['/listings/city/hyderabad/uppal', '/listings/city/hyderabad'],
  ['/listings/city/perambalur', '/listings/state/tamil-nadu'],
  ['/listings/city/perambalur/peb', '/listings/state/tamil-nadu'],
  ['/listings/city/kolar/narsapura', '/listings/city/kolar'],
  ['/listings/city/khargone', '/listings/state/madhya-pradesh'],
  ['/listings/city/rajkot/bamanbore', '/listings/city/rajkot'],
  ['/listings/city/cuttack/tangi', '/listings/city/cuttack'],
  ['/listings/city/tirupattur', '/listings/state/tamil-nadu'],
  ['/listings/city/aligarh', '/listings/state/uttar-pradesh'],
  ['/listings/city/dharuhera', '/listings/state/haryana'],
  ['/listings/city/buldhana', '/listings/state/maharashtra'],
  ['/listings/city/delhi/bamnoli-bharthal', '/listings/city/delhi'],
  ['/listings/city/dhar', '/listings/state/madhya-pradesh'],
  ['/listings/city/hyderabad/nacharem', '/listings/city/hyderabad'],
  ['/listings/city/puducherry/peb', '/listings/city/puducherry'],
  ['/listings/city/hoskote/peb', '/listings/state/karnataka'],
  ['/listings/city/jamnagar/peb', '/listings/city/jamnagar'],
  ['/listings/state/puducherry/peb', '/listings/state/puducherry'],
];

test('every dead URL in the brief 301s to the parent the brief names', () => {
  assert.equal(DEAD_PAGES.length, 23);
  for (const [from, to] of DEAD_PAGES) assert.equal(target(from), to, from);
});

test('dead pages keep tracking parameters but drop the page number they no longer have', () => {
  assert.equal(target('/listings/city/rohtak?utm_source=gsc&page=3'), '/listings/state/haryana?utm_source=gsc');
  assert.equal(target('/listings/city/hyderabad/uppal?page=2'), '/listings/city/hyderabad');
});

test('the rule keeps climbing: empty parents are skipped and /listings is the last resort', () => {
  // Unknown city, so no state to climb to.
  assert.equal(target('/listings/city/atlantis'), '/listings');
  assert.equal(target('/listings/city/atlantis/peb'), '/listings');
  // Known state with no page of its own.
  assert.equal(target('/listings/city/rohtak/peb'), '/listings/state/haryana');
  assert.equal(listingRedirectTarget('/listings/city/rohtak', '', { pages, cityStates: { rohtak: 'nowhere' } }, redirects), '/listings');
  assert.equal(target('/listings/state/atlantis'), '/listings');
  assert.equal(target('/listings/state/atlantis/rcc'), '/listings');
  // A city that redirects to another place cannot loop.
  const looping = { '/listings/city/a': '/listings/city/b', '/listings/city/b': '/listings/city/a' };
  assert.equal(listingRedirectTarget('/listings/city/a/x', '', { pages: {}, cityStates: {} }, looping), '/listings/city/b/x');
  assert.equal(listingRedirectTarget('/listings/city/c/x', '', { pages: {}, cityStates: { c: 'd' } }, { '/listings/state/d': '/listings/city/c' }), '/listings');
});

test('published pages are served untouched, including valid back pages and filtered searches', () => {
  for (const url of ['/listings/city/hyderabad', '/listings/city/hyderabad?page=10', '/listings/city/hyderabad?page=1',
    '/listings/city/hyderabad?utm_source=x', '/listings/city/pune/peb', '/listings/city/hyderabad?page=40&type=PEB',
    '/listings/city/hyderabad?page=40&pageSize=10', '/listings/city/hyderabad?page=abc', '/listings/city/hyderabad?page=0',
    '/listings/city/bhiwandi/dapode', '/listings/city/hosur/peb']) {
    assert.equal(target(url), undefined, url);
  }
});

test('?page past the last page goes to page one and keeps other parameters', () => {
  assert.equal(target('/listings/city/hyderabad?page=11'), '/listings/city/hyderabad');
  assert.equal(target('/listings/city/hyderabad?page=400&utm_medium=organic'), '/listings/city/hyderabad?utm_medium=organic');
  assert.equal(target('/listings/city/hyderabad?page=11&pageSize=21'), '/listings/city/hyderabad?pageSize=21');
  assert.equal(target('/listings/city/pune/peb?page=3'), '/listings/city/pune/peb');
  // Duplicate page parameters are a noindex search, not a catalogue page.
  assert.equal(target('/listings/city/hyderabad?page=11&page=12'), undefined);
});

test('merged duplicates (part 3a) redirect from the middleware exactly as vercel.json does', async () => {
  const config = JSON.parse(await fs.readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  const resolver = createStaticRouting(config, async () => null);
  const merges = [
    ['/listings/city/goa', '/listings/state/goa'],
    ['/listings/city/goa?page=2', '/listings/state/goa?page=2'],
    ['/listings/city/goa/peb', '/listings/state/goa'],
    ['/listings/city/goa/rcc', '/listings/state/goa'],
    ['/listings/state/chandigarh', '/listings/city/chandigarh'],
    ['/listings/state/chandigarh/rcc', '/listings/city/chandigarh'],
    ['/listings/state/delhi', '/listings/city/delhi'],
    ['/listings/state/delhi/peb', '/listings/city/delhi/peb'],
    ['/listings/state/delhi/rcc', '/listings/city/delhi/rcc'],
  ];
  for (const [from, to] of merges) {
    assert.equal(target(from), to, from);
    const response = await resolver(new URL(`https://wareongo.com${from}`));
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.location, to, from);
  }
  // The other Goa town pages are untouched.
  for (const town of ['north-goa', 'mapusa', 'south-goa', 'vasco-da-gama', 'margao', 'mormugao', 'panaji']) {
    assert.equal(hubRedirectTarget(redirects, `/listings/city/${town}`), undefined, town);
  }
});

test('mixed-case and malformed listing paths', () => {
  assert.equal(target('/listings/city/Hyderabad'), '/listings/city/hyderabad');
  assert.equal(target('/listings/city/Hyderabad?page=2'), '/listings/city/hyderabad?page=2');
  assert.equal(target('/listings/State/Delhi'), '/listings/city/delhi');
  for (const url of ['/listings', '/listings/', '/listings/city', '/listings/city/hyderabad/', '/listings/region/x',
    '/listings/city/a/b/c', '/listings/city/%20x', '/listings/city/a_b', '/warehouse/1']) {
    const parsed = new URL(url, 'https://wareongo.com');
    assert.equal(listingRedirectTarget(parsed.pathname, parsed.search, routes, redirects), undefined, url);
  }
});

test('only GET and HEAD redirect, with a permanent status and no-store caching', () => {
  const response = listingRedirect(new Request('https://wareongo.com/listings/city/rohtak?x=1'), routes, redirects);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), '/listings/state/haryana?x=1');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(listingRedirect(new Request('https://wareongo.com/listings/city/rohtak', { method: 'HEAD' }), routes, redirects).status, 301);
  assert.equal(listingRedirect(new Request('https://wareongo.com/listings/city/rohtak', { method: 'POST' }), routes, redirects), undefined);
  assert.equal(listingRedirect(new Request('https://wareongo.com/listings/city/hyderabad'), routes, redirects), undefined);
});

test('PEB/RCC canonicals point at the parent hub, except the three held pages', () => {
  assert.deepEqual([...HELD_TYPE_PAGES].sort(), ['/listings/city/delhi/rcc', '/listings/city/hosur/peb', '/listings/city/kochi/peb']);
  assert.equal(listingCanonicalPath('/listings/city/pune/peb'), '/listings/city/pune');
  assert.equal(listingCanonicalPath('/listings/state/haryana/rcc'), '/listings/state/haryana');
  assert.equal(listingCanonicalPath('/listings/state/telangana/peb'), '/listings/state/telangana');
  for (const held of HELD_TYPE_PAGES) assert.equal(listingCanonicalPath(held), null, held);
  assert.equal(listingCanonicalPath('/listings/city/delhi/peb'), '/listings/city/delhi');
  for (const other of ['/listings/city/pune', '/listings/city/bhiwandi/dapode', '/listings', '/listings/city/pune/pebble']) {
    assert.equal(listingCanonicalPath(other), null, other);
  }
  assert.equal(typePageParent('/listings/city/hosur/peb'), '/listings/city/hosur');
});

test('page-number row windows match the brief', () => {
  const row = (current, total) => pageLinkItems(current, total).map(item => item === 'gap' ? '…' : item).join(' ');
  assert.equal(row(1, 1), '');
  assert.equal(row(1, 0), '');
  assert.equal(row(2, 7), '1 2 3 4 5 6 7');
  assert.equal(row(1, 10), '1 2 … 10');
  assert.equal(row(3, 10), '1 2 3 4 … 10');
  assert.equal(row(5, 10), '1 … 4 5 6 … 10');
  assert.equal(row(9, 10), '1 … 8 9 10');
  assert.equal(row(10, 10), '1 … 9 10');
  assert.equal(row(2, 8), '1 2 3 … 8');
  assert.equal(row(99, 10), '1 … 9 10');
  // Every window is ordered, unique, starts at 1 and ends at the last page.
  for (let total = 2; total <= 40; total++) for (let current = 1; current <= total; current++) {
    const numbers = pageLinkItems(current, total).filter(item => item !== 'gap');
    assert.equal(numbers[0], 1);
    assert.equal(numbers.at(-1), total);
    assert.ok(numbers.includes(current));
    assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b));
    assert.ok(total <= 7 ? numbers.length === total : numbers.length <= 5);
  }
});

test('city parents grow from live data and never forget an emptied city', () => {
  const slugify = name => name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  const merged = mergeCityStates({ rohtak: 'haryana', pune: 'wrong' }, [
    { city: 'Pune', state: 'Maharashtra' }, { city: 'pune', state: 'maharashtra' }, { city: 'Pune', state: 'Karnataka' },
    { city: 'Bangalore', state: 'Karnataka' }, { city: '', state: 'Goa' }, { city: 'Goa', state: null },
  ], canonicalListingLocation, slugify);
  assert.deepEqual(merged, { bengaluru: 'karnataka', pune: 'maharashtra', rohtak: 'haryana' });
  for (const [city, state] of [['rohtak', 'haryana'], ['perambalur', 'tamil-nadu'], ['khargone', 'madhya-pradesh'],
    ['tirupattur', 'tamil-nadu'], ['aligarh', 'uttar-pradesh'], ['dharuhera', 'haryana'], ['buldhana', 'maharashtra'],
    ['dhar', 'madhya-pradesh'], ['hoskote', 'karnataka']]) assert.equal(cityStates[city], state, city);
});

test('the route map lists only fully written listing pages and refuses an empty catalogue', async () => {
  const dist = await fs.mkdtemp(path.join(os.tmpdir(), 'listing-routes-'));
  try {
    const write = async (url, page) => {
      const file = path.join(dist, '__catalogue', url, String(page), 'index.html');
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, '<html></html>');
    };
    const statesFile = path.join(dist, 'states.json');
    await fs.writeFile(statesFile, JSON.stringify({ rohtak: 'haryana' }));
    const report = { pages: [{ path: '/listings', totalPages: 2 }, { path: '/listings/city/pune', totalPages: 2 },
      { path: '/overview/maharashtra', totalPages: 3 }] };
    await fs.writeFile(path.join(dist, 'catalogue-build-report.json'), JSON.stringify(report));
    for (const [url, page] of [['/listings', 1], ['/listings', 2], ['/listings/city/pune', 1]]) await write(url, page);
    await assert.rejects(generateListingRouteMap(dist, statesFile), /ENOENT/);
    await write('/listings/city/pune', 2);
    const map = await generateListingRouteMap(dist, statesFile);
    assert.deepEqual(map, { pages: { '/listings': 2, '/listings/city/pune': 2 }, cityStates: { rohtak: 'haryana' } });
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(dist, 'listing-route-map.json'), 'utf8')), map);
    await fs.writeFile(path.join(dist, 'catalogue-build-report.json'), JSON.stringify({ pages: [{ path: '/listings', totalPages: 2 }] }));
    await assert.rejects(generateListingRouteMap(dist, statesFile), /empty listing route map/);
  } finally { await fs.rm(dist, { recursive: true, force: true }); }
});

test('the real middleware bundles for a web runtime and routes listings and warehouses', async () => {
  const { outputFiles } = await build({
    entryPoints: [path.join(root, 'middleware.ts')], bundle: true, write: false, platform: 'browser', format: 'esm', target: 'es2022',
    plugins: [{ name: 'dist-fixtures', setup(b) {
      b.onResolve({ filter: /^\.\/dist\/.*\.json$/ }, args => ({ path: args.path, namespace: 'dist' }));
      b.onLoad({ filter: /.*/, namespace: 'dist' }, args => ({ loader: 'json', contents: JSON.stringify(args.path.includes('listing')
        ? routes : { 2096: '/warehouse/30000-sqft-peb-warehouse-bengaluru-2096' }) }));
    } }],
  });
  const { default: middleware, config } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
  assert.deepEqual(config.matcher, ['/warehouse/:path*', '/listings/:path*']);
  const run = url => middleware(new Request(`https://wareongo.com${url}`));
  assert.equal(run('/listings/city/hoskote/peb').headers.get('location'), '/listings/state/karnataka');
  assert.equal(run('/listings/city/goa').headers.get('location'), '/listings/state/goa');
  assert.equal(run('/listings/city/hyderabad?page=11').headers.get('location'), '/listings/city/hyderabad');
  assert.equal(run('/listings/city/hyderabad?page=4'), undefined);
  assert.equal(run('/listings'), undefined);
  const warehouse = run('/warehouse/32000-sqft-peb-warehouse-bengaluru-2096');
  assert.equal(warehouse.status, 308);
  assert.equal(warehouse.headers.get('location'), '/warehouse/30000-sqft-peb-warehouse-bengaluru-2096');
  assert.equal(run('/warehouse/30000-sqft-peb-warehouse-bengaluru-2096'), undefined);
});
