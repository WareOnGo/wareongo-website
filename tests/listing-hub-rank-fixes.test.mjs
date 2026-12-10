// Listing hub rank fixes (dev brief, 9 Dec 2026): the acceptance checks of
// parts 1, 2 and 4, against the server-rendered HTML crawlers read first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { listingSitemapPaths } from '../scripts/generate-sitemap.mjs';
import { hubRedirectTarget } from '../src/lib/listingRoutes.mjs';

const redirects = JSON.parse(await fs.readFile(new URL('../src/data/listingHubRedirects.json', import.meta.url), 'utf8'));
const finalPath = path => hubRedirectTarget(redirects, path) ?? path;

const { outputFiles } = await build({
  stdin: { contents: `
    import { renderToString } from 'react-dom/server';
    import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom/server';
    import { createMemoryRouter, RouterProvider } from 'react-router-dom';
    import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
    import { HelmetProvider } from 'react-helmet-async';
    import { AuthProvider } from './src/context/AuthContext';
    import Listings from './src/pages/Listings';
    import LocationListings from './src/pages/LocationListings';
    import WarehouseDetail from './src/pages/WarehouseDetail';
    import Footer from './src/components/Footer';
    import ListingPageBreak from './src/components/ListingPageBreak';
    import { transformWarehouseData, transformWarehouseDetailData } from './src/services/warehouseAPI';
    import { DEFAULT_FILTERS } from './src/lib/listingSearch';
    export { createListingBreadcrumbs, warehouseHubLinks } from './src/lib/listingBreadcrumbs';
    export { stateListingCities } from './src/lib/stateCities';
    export { nearbyMicromarkets, listingCentroid } from './src/lib/listingBreaks';
    export { DEFAULT_FILTERS };

    const cards = (count, city, state, first = 900) => Array.from({ length: count }, (_, i) => transformWarehouseData({
      id: first - i, city, state, warehouseType: 'PEB', address: 'Fixture warehouse', photos: [], totalSpaceSqft: [10000], micromarket: [],
    }));
    async function renderRoute(url, element, loaderData) {
      const handler = createStaticHandler([{ path: '*', loader: () => loaderData ?? null, element }]);
      const context = await handler.query(new Request('https://wareongo.com' + url));
      if (context.errors) throw new Error(JSON.stringify(context.errors));
      const helmet = {};
      const html = renderToString(<HelmetProvider context={helmet}><StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
      const h = helmet.helmet;
      return '<!doctype html><html><head>' + h.title.toString() + h.link.toString() + h.meta.toString() + h.script.toString()
        + '</head><body>' + html + '</body></html>';
    }
    const app = (child, client = new QueryClient()) => <AuthProvider><QueryClientProvider client={client}>{child}</QueryClientProvider></AuthProvider>;

    /** A location hub as its loader seeds it: the requested page of 21 cards. */
    export function renderHub({ url, type, canonical, slug, totalItems, warehouseType, parentCity, overview, nearby, overviewFaqs, typeCounts }) {
      const search = new URL('https://wareongo.com' + url).search.slice(1);
      const page = Number(new URLSearchParams(search).get('page') ?? 1);
      const totalPages = Math.ceil(totalItems / 21);
      const seed = { type, canonical, slug, warehouseType, parentCity, overview, nearby, overviewFaqs, typeCounts,
        overviewPath: overview ? '/overview/fixture' : undefined,
        warehouses: cards(Math.min(21, totalItems - (page - 1) * 21), parentCity?.canonical ?? canonical, 'Fixture State', 900 - (page - 1) * 21),
        seedSearch: search, fetchedAt: Date.now(),
        pagination: { currentPage: page, pageSize: 21, totalPages, totalItems },
        filters: { ...DEFAULT_FILTERS, ...(type === 'state' ? { state: canonical } : { city: parentCity?.canonical ?? canonical }),
          ...(type === 'micromarket' ? { micromarket: slug } : {}), warehouseTypes: warehouseType ? [warehouseType] : [] },
        summary: { minSize: 10000, maxSize: 10000, cities: [] },
      };
      return renderRoute(url, app(<LocationListings />), seed);
    }

    export function renderCatalogue(url, totalItems) {
      const page = Number(new URL('https://wareongo.com' + url).searchParams.get('page') ?? 1);
      const seed = { warehouses: cards(21, 'Bengaluru', 'Karnataka', 3000 - page * 21), seedSearch: page > 1 ? 'page=' + page : '',
        fetchedAt: Date.now(), pagination: { currentPage: page, pageSize: 21, totalPages: Math.ceil(totalItems / 21), totalItems } };
      return renderRoute(url, app(<Listings />), seed);
    }

    export function renderWarehouse({ id, city, state, ancestors }) {
      const data = { ...transformWarehouseDetailData({
        id, city, state, warehouseType: 'PEB', address: 'Fixture address', photos: [], totalSpaceSqft: [4500],
        clearHeightFt: '30 ft', numberOfDocks: '2', ratePerSqft: '22', fireNocAvailable: true, compliances: '',
      }), specs: null, related: [], breadcrumbAncestors: ancestors };
      return renderRoute('/warehouse/4500-sqft-peb-warehouse-' + city.toLowerCase() + '-' + id, app(<WarehouseDetail />), data);
    }

    export const renderFooter = () => renderToString(<RouterProvider router={createMemoryRouter([
      { path: '*', element: <AuthProvider><Footer /></AuthProvider> }])} />);

    /** The mid-grid break with its micromarket query already answered. */
    export function renderMarketBreak(filters, markets) {
      const client = new QueryClient();
      client.setQueryData(['listing-break-micromarkets'], markets);
      return renderToString(<RouterProvider router={createMemoryRouter([{ path: '*', element:
        <QueryClientProvider client={client}><ListingPageBreak kind="micromarkets" filters={filters} search="" pageSize={21} /></QueryClientProvider> }])} />);
    }
  `, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  loader: { '.css': 'empty', '.png': 'dataurl' }, drop: ['console'],
  alias: { 'react-helmet-async': './node_modules/react-helmet-async/lib/index.esm.js' },
  define: { 'process.env.NODE_ENV': '"production"', '__DEV_SERVER__': 'false',
    'import.meta.env': JSON.stringify({ SSR: true, PROD: false, DEV: false }) },
});
const compiled = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const {
  renderHub, renderCatalogue, renderWarehouse, renderFooter, renderMarketBreak, DEFAULT_FILTERS,
  createListingBreadcrumbs, warehouseHubLinks, stateListingCities, nearbyMicromarkets, listingCentroid,
} = compiled.exports;

const parse = html => new JSDOM(html).window.document;
const visibleText = doc => {
  const body = doc.body.cloneNode(true);
  body.querySelectorAll('script').forEach(node => node.remove());
  return body.textContent.replace(/\s+/g, ' ');
};
const schemas = doc => [...doc.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
const pageRow = doc => {
  const nav = doc.querySelector('nav[data-listing-pages]');
  if (!nav) return null;
  return [...nav.children].map(node => node.tagName === 'A' ? `${node.textContent}=${node.getAttribute('href')}`
    : node.getAttribute('aria-current') === 'page' ? `[${node.textContent}]` : node.textContent).join(' ');
};
const hyderabad = { type: 'city', canonical: 'Hyderabad', slug: 'hyderabad', totalItems: 200,
  overviewFaqs: [{ q: 'Which warehouse sizes are listed in Hyderabad?', a: 'Listings range from small godowns to large PEB sheds.' }] };

// ---- Part 1: back pages ----------------------------------------------------

test('part 1: every page carries a row of real page links under "Load more", page one by its clean URL', async () => {
  const p = '/listings/city/hyderabad';
  const row = async page => pageRow(parse(await renderHub({ ...hyderabad, url: page > 1 ? `${p}?page=${page}` : p })));
  assert.equal(await row(1), `[1] 2=${p}?page=2 … 10=${p}?page=10 Next >=${p}?page=2`);
  assert.equal(await row(3), `< Prev=${p}?page=2 1=${p} 2=${p}?page=2 [3] 4=${p}?page=4 … 10=${p}?page=10 Next >=${p}?page=4`);
  assert.equal(await row(5), `< Prev=${p}?page=4 1=${p} … 4=${p}?page=4 [5] 6=${p}?page=6 … 10=${p}?page=10 Next >=${p}?page=6`);
  assert.equal(await row(10), `< Prev=${p}?page=9 1=${p} … 9=${p}?page=9 [10]`);
  // Up to seven pages, every number shows.
  const seven = pageRow(parse(await renderHub({ ...hyderabad, totalItems: 147, url: `${p}?page=2` })));
  assert.equal(seven, `< Prev=${p} 1=${p} [2] ${[3, 4, 5, 6, 7].map(n => `${n}=${p}?page=${n}`).join(' ')} Next >=${p}?page=3`);
  // One page: nothing to link.
  assert.equal(pageRow(parse(await renderHub({ ...hyderabad, totalItems: 21, url: p }))), null);
});

test('part 1: the row is plain anchors directly below the unchanged "Load more" button', async () => {
  const doc = parse(await renderHub({ ...hyderabad, url: '/listings/city/hyderabad?page=3' }));
  const pager = doc.querySelector('[data-testid="listings-load-more"]');
  const loadMore = [...pager.querySelectorAll('a')].find(a => a.textContent === 'Load more warehouses');
  assert.ok(loadMore, 'the button is still there');
  assert.equal(loadMore.getAttribute('href'), '/listings/city/hyderabad?page=4');
  const nav = pager.querySelector('nav[data-listing-pages]');
  assert.ok(loadMore.compareDocumentPosition(nav) & doc.defaultView.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(nav.querySelectorAll('button, [onclick]').length, 0);
  for (const link of nav.querySelectorAll('a')) {
    assert.match(link.getAttribute('href'), /^\/listings\/city\/hyderabad(\?page=([2-9]|10))?$/);
    assert.doesNotMatch(link.getAttribute('href'), /page=1(?!0)/, 'never a ?page=1 copy of page one');
  }
  assert.equal(nav.querySelector('a[rel="prev"]').getAttribute('href'), '/listings/city/hyderabad?page=2');
  assert.equal(nav.querySelector('a[rel="next"]').getAttribute('href'), '/listings/city/hyderabad?page=4');
  assert.match(nav.querySelector('[aria-current="page"]').className, /font-semibold/);
});

test('part 1: the all-listings catalogue gets the same row', async () => {
  const doc = parse(await renderCatalogue('/listings?page=2', 21 * 12));
  assert.equal(pageRow(doc), '< Prev=/listings 1=/listings [2] 3=/listings?page=3 … 12=/listings?page=12 Next >=/listings?page=3');
});

test('part 1 check: page 4 has its own canonical, no FAQ text or schema, and links page one; page one is unchanged', async () => {
  const back = parse(await renderHub({ ...hyderabad, url: '/listings/city/hyderabad?page=4' }));
  assert.equal(back.querySelector('link[rel="canonical"]').href, 'https://wareongo.com/listings/city/hyderabad?page=4');
  assert.equal(back.querySelectorAll('meta[name="robots"]').length, 0, 'no noindex');
  assert.ok(!visibleText(back).includes('Which warehouse sizes are listed in Hyderabad?'));
  assert.ok(!visibleText(back).includes('Frequently Asked Questions'));
  assert.equal(schemas(back).filter(s => s['@type'] === 'FAQPage').length, 0);
  assert.equal(schemas(back).filter(s => s['@type'] === 'CollectionPage').length, 1);
  assert.ok(back.querySelector('nav[data-listing-pages] a[href="/listings/city/hyderabad"]'));
  assert.equal(back.querySelector('[data-listing-content-line]'), null, 'CMS intro is page one only');
  assert.equal(back.querySelector('#listing-summary'), null);
  for (const kept of ['#location-title', '[data-warehouse-card]', 'nav[aria-label="Breadcrumb"], ol']) assert.ok(back.querySelector(kept), kept);

  const first = parse(await renderHub({ ...hyderabad, url: '/listings/city/hyderabad' }));
  assert.equal(first.querySelector('link[rel="canonical"]').href, 'https://wareongo.com/listings/city/hyderabad');
  assert.ok(visibleText(first).includes('Which warehouse sizes are listed in Hyderabad?'));
  assert.equal(schemas(first).filter(s => s['@type'] === 'FAQPage').length, 1);
  assert.ok(first.querySelector('#listing-summary'));

  // A published CMS header line (Gurugram has one) is page-one copy too.
  const gurugram = { type: 'city', canonical: 'Gurugram', slug: 'gurugram', totalItems: 65 };
  const line = async url => parse(await renderHub({ ...gurugram, url })).querySelector('[data-listing-content-line]')?.textContent;
  assert.equal(await line('/listings/city/gurugram'), 'The official spelling is Gurugram.');
  assert.equal(await line('/listings/city/gurugram?page=2'), undefined);
});

// ---- Part 2: PEB and RCC pages ----------------------------------------------

test('part 2: PEB/RCC pages and their back pages name the parent page one; the three held pages keep their own', async () => {
  const canonical = async (url, type, canonicalName, slug, warehouseType, totalItems = 60) =>
    parse(await renderHub({ url, type, canonical: canonicalName, slug, warehouseType, totalItems })).querySelector('link[rel="canonical"]').href;
  assert.equal(await canonical('/listings/city/pune/peb', 'city', 'Pune', 'pune', 'PEB'), 'https://wareongo.com/listings/city/pune');
  assert.equal(await canonical('/listings/city/pune/peb?page=2', 'city', 'Pune', 'pune', 'PEB'), 'https://wareongo.com/listings/city/pune');
  assert.equal(await canonical('/listings/state/haryana/rcc?page=3', 'state', 'Haryana', 'haryana', 'RCC'), 'https://wareongo.com/listings/state/haryana');
  assert.equal(await canonical('/listings/state/telangana/peb', 'state', 'Telangana', 'telangana', 'PEB'), 'https://wareongo.com/listings/state/telangana');
  assert.equal(await canonical('/listings/city/hosur/peb', 'city', 'Hosur', 'hosur', 'PEB'), 'https://wareongo.com/listings/city/hosur/peb');
  assert.equal(await canonical('/listings/city/kochi/peb?page=2', 'city', 'Kochi', 'kochi', 'PEB'), 'https://wareongo.com/listings/city/kochi/peb?page=2');
  assert.equal(await canonical('/listings/city/delhi/rcc', 'city', 'Delhi', 'delhi', 'RCC'), 'https://wareongo.com/listings/city/delhi/rcc');
  assert.equal(await canonical('/listings/city/delhi/peb', 'city', 'Delhi', 'delhi', 'PEB'), 'https://wareongo.com/listings/city/delhi');
  // The filter links to the type pages stay for visitors.
  const pune = parse(await renderHub({ url: '/listings/city/pune', type: 'city', canonical: 'Pune', slug: 'pune', totalItems: 60, typeCounts: { PEB: 24, RCC: 9 } }));
  assert.match(pune.querySelector('a[href="/listings/city/pune/peb"]').textContent, /PEB warehouses\s*\(24\)/);
  assert.ok(pune.querySelector('a[href="/listings/city/pune/rcc"]'));
});

test('part 2: the sitemap lists no PEB/RCC page except the three held ones, and no merged hub', () => {
  const place = (slug, count = 10) => ({ canonical: slug, slug, count });
  const combo = (slug, warehouseType) => ({ location: place(slug), warehouseType, count: 3 });
  const paths = listingSitemapPaths({
    cities: ['pune', 'hosur', 'kochi', 'delhi', 'goa', 'chandigarh'].map(slug => place(slug)),
    micromarkets: [{ canonical: 'Dapode', slug: 'dapode', count: 6, parentCity: 'Bhiwandi', citySlug: 'bhiwandi' }],
    states: ['maharashtra', 'goa', 'delhi', 'chandigarh'].map(slug => place(slug)),
    cityTypeCombos: [combo('pune', 'PEB'), combo('pune', 'RCC'), combo('hosur', 'PEB'), combo('hosur', 'RCC'), combo('kochi', 'PEB'),
      combo('delhi', 'PEB'), combo('delhi', 'RCC'), combo('goa', 'PEB')],
    stateTypeCombos: [combo('maharashtra', 'PEB'), combo('delhi', 'RCC'), combo('goa', 'RCC')],
  }, redirects).map(entry => entry.path);
  assert.deepEqual(paths.filter(path => /\/(peb|rcc)$/.test(path)).sort(),
    ['/listings/city/delhi/rcc', '/listings/city/hosur/peb', '/listings/city/kochi/peb']);
  for (const merged of ['/listings/city/goa', '/listings/state/delhi', '/listings/state/chandigarh']) assert.ok(!paths.includes(merged), merged);
  for (const kept of ['/listings/state/goa', '/listings/city/delhi', '/listings/city/chandigarh', '/listings/city/bhiwandi/dapode']) {
    assert.ok(paths.includes(kept), kept);
  }
});

// ---- Part 4a: warehouse pages --------------------------------------------------

test('part 4a: warehouse pages link their micromarket and city as plain anchors directly below the callback button', async () => {
  const bhiwandi = parse(await renderWarehouse({ id: 2311, city: 'Bhiwandi', state: 'Maharashtra', ancestors: [
    { label: 'Maharashtra', path: '/listings/state/maharashtra' }, { label: 'Bhiwandi', path: '/listings/city/bhiwandi' },
    { label: 'Dapode', path: '/listings/city/bhiwandi/dapode' }] }));
  const actions = bhiwandi.querySelector('[data-analytics-section="contact_actions"]');
  const button = [...actions.querySelectorAll('button')].find(b => b.textContent.includes('Request a callback'));
  const links = [...actions.querySelectorAll('p a')];
  assert.deepEqual(links.map(a => a.outerHTML), [
    '<a href="/listings/city/bhiwandi/dapode">More warehouses in Dapode →</a>',
    '<a href="/listings/city/bhiwandi">All warehouses in Bhiwandi →</a>',
  ]);
  assert.ok(button.compareDocumentPosition(links[0]) & bhiwandi.defaultView.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(links[0].closest('[hidden], details, [aria-hidden="true"], footer'), null, 'visible without a click');

  // The brief's raw-HTML check, verbatim.
  const mumbai = await renderWarehouse({ id: 1450, city: 'Mumbai', state: 'Maharashtra', ancestors: [
    { label: 'Maharashtra', path: '/listings/state/maharashtra' }, { label: 'Mumbai', path: '/listings/city/mumbai' }] });
  assert.ok(mumbai.includes('<a href="/listings/city/mumbai">All warehouses in Mumbai →</a>'));
  assert.ok(!mumbai.includes('More warehouses in'), 'no micromarket, city link only');
  assert.ok(!/View more|Click here/i.test(mumbai));

  const none = parse(await renderWarehouse({ id: 7, city: 'Nowhere', state: 'Nowhere', ancestors: [] }));
  assert.equal(none.querySelector('[data-analytics-section="contact_actions"] p'), null);
});

test('part 4a: hub links follow verified crumbs and fall back to the state when the city has no page of its own', () => {
  assert.deepEqual(warehouseHubLinks([{ label: 'Goa', path: '/listings/state/goa' }]),
    [{ label: 'All warehouses in Goa →', path: '/listings/state/goa' }]);
  assert.deepEqual(warehouseHubLinks([{ label: 'Karnataka', path: '/listings/state/karnataka' }, { label: 'Bengaluru', path: '/listings/city/bengaluru' },
    { label: 'Hoskote', path: '/listings/city/bengaluru/hoskote' }]).map(l => l.path), ['/listings/city/bengaluru/hoskote', '/listings/city/bengaluru']);
  assert.deepEqual(warehouseHubLinks(undefined), []);
  assert.deepEqual(warehouseHubLinks([{ label: 'Listings', path: '/listings' }, { label: 'Current' }]), []);
});

test('part 3a: breadcrumbs (and so the warehouse links) skip merged hubs and never repeat a place', () => {
  const place = (slug, stateSlug, ids) => ({ name: slug[0].toUpperCase() + slug.slice(1), slug, stateSlug, listingIds: ids });
  const route = (slug, count = 5) => ({ canonical: slug[0].toUpperCase() + slug.slice(1), slug, count });
  const crumbs = createListingBreadcrumbs(
    { cities: [place('delhi', 'delhi', [1, 2]), place('goa', 'goa', [3]), place('chandigarh', 'chandigarh', [4]), place('pune', 'maharashtra', [5])],
      states: [place('delhi', null, [1, 2]), place('goa', null, [3, 6]), place('chandigarh', null, [4]), place('maharashtra', null, [5])] },
    [{ name: 'Bamnoli', slug: 'bamnoli', citySlug: 'delhi', stateSlug: 'delhi', listingIds: [2], listings: 9, hasPage: true }],
    { cities: ['delhi', 'goa', 'chandigarh', 'pune'].map(s => route(s)), states: ['delhi', 'goa', 'chandigarh', 'maharashtra'].map(s => route(s)) },
    finalPath,
  );
  const paths = items => items.map(item => `${item.label}:${item.path}`);
  assert.deepEqual(paths(crumbs.warehouse(1)), ['Delhi:/listings/city/delhi']);
  assert.deepEqual(paths(crumbs.warehouse(2)), ['Delhi:/listings/city/delhi', 'Bamnoli:/listings/city/delhi/bamnoli']);
  assert.deepEqual(paths(crumbs.warehouse(3)), ['Goa:/listings/state/goa']);
  assert.deepEqual(paths(crumbs.warehouse(4)), ['Chandigarh:/listings/city/chandigarh']);
  assert.deepEqual(paths(crumbs.warehouse(5)), ['Maharashtra:/listings/state/maharashtra', 'Pune:/listings/city/pune']);
  assert.deepEqual(crumbs.city('delhi'), [], 'the Delhi page does not link itself');
  assert.deepEqual(paths(crumbs.city('pune')), ['Maharashtra:/listings/state/maharashtra']);
  assert.deepEqual(paths(crumbs.micromarket('delhi', 'bamnoli', 'Bamnoli')), ['Delhi:/listings/city/delhi']);
  assert.deepEqual(warehouseHubLinks(crumbs.warehouse(3)), [{ label: 'All warehouses in Goa →', path: '/listings/state/goa' }]);
  // Without a resolver the old behaviour stands.
  const plain = createListingBreadcrumbs({ cities: [place('delhi', 'delhi', [1])], states: [place('delhi', null, [1])] }, [],
    { cities: [route('delhi')], states: [route('delhi')] });
  assert.deepEqual(paths(plain.warehouse(1)), ['Delhi:/listings/state/delhi', 'Delhi:/listings/city/delhi']);
});

// ---- Part 4b: micromarket pages ---------------------------------------------

const dapodeNearby = { name: 'Dapode', city: { name: 'Bhiwandi', path: '/listings/city/bhiwandi', listings: 50 }, markets: [
  { name: 'Padgha', path: '/listings/city/bhiwandi/padgha', listings: 18 },
  { name: 'Dhamangaon', path: '/listings/city/bhiwandi/dhamangaon', listings: 8 },
  { name: 'Kalher', path: '/listings/city/bhiwandi/kalher', listings: 6 },
  { name: 'Amane', path: '/listings/city/bhiwandi/amane', listings: 5 }] };
const dapode = { type: 'micromarket', canonical: 'Dapode', slug: 'dapode', parentCity: { canonical: 'Bhiwandi', slug: 'bhiwandi' } };

test('part 4b check: /listings/city/bhiwandi/dapode shows "Warehouses near Dapode" after its 6 listings, in the HTML', async () => {
  const html = await renderHub({ ...dapode, totalItems: 6, nearby: dapodeNearby, url: '/listings/city/bhiwandi/dapode' });
  const doc = parse(html);
  const block = doc.querySelector('section.listing-break--nearby');
  assert.equal(block.querySelector('h2').textContent, 'Warehouses near Dapode');
  assert.equal(block.querySelector('p').textContent, 'All listings in Bhiwandi');
  const chips = [...block.querySelectorAll('li a')].map(a => `${a.querySelector('span').textContent} ${a.querySelector('.listing-break__count').firstChild.textContent}=${a.getAttribute('href')}`);
  assert.deepEqual(chips, ['Padgha 18=/listings/city/bhiwandi/padgha', 'Dhamangaon 8=/listings/city/bhiwandi/dhamangaon',
    'Kalher 6=/listings/city/bhiwandi/kalher', 'Amane 5=/listings/city/bhiwandi/amane', 'All of Bhiwandi 50=/listings/city/bhiwandi']);
  assert.ok(block.querySelectorAll('a[href^="/listings/city/bhiwandi/"]').length >= 3, '3 or more other Bhiwandi micromarkets');
  assert.equal(doc.querySelectorAll('[data-warehouse-card]').length, 6);
  assert.ok(html.indexOf('listing-break--nearby') > html.lastIndexOf('data-warehouse-card='), 'directly after the listings');
  assert.ok(html.indexOf('listing-break--nearby') < (html.indexOf('id="listing-summary"') >>> 0));
  // Same design as the mid-grid break.
  assert.ok(block.classList.contains('listing-break') && block.classList.contains('listing-break--markets'));
  // Without data from the loader (an older payload) nothing renders.
  assert.equal(parse(await renderHub({ ...dapode, totalItems: 6, url: '/listings/city/bhiwandi/dapode' })).querySelector('.listing-break--nearby'), null);
});

test('part 4b: the mid-grid break names the micromarket; other pages keep their heading', () => {
  const markets = [{ name: 'Dapode', slug: 'dapode', parentCity: 'Bhiwandi', parentState: 'Maharashtra', citySlug: 'bhiwandi', hasPage: true, listings: 6 },
    { name: 'Padgha', slug: 'padgha', parentCity: 'Bhiwandi', parentState: 'Maharashtra', citySlug: 'bhiwandi', hasPage: true, listings: 18 }];
  const heading = html => parse(html).querySelector('h2').textContent;
  assert.equal(heading(renderMarketBreak({ ...DEFAULT_FILTERS, city: 'Bhiwandi', micromarket: 'dapode' }, markets)), 'Warehouses near Dapode');
  assert.equal(heading(renderMarketBreak({ ...DEFAULT_FILTERS, city: 'Bhiwandi', micromarket: 'dewas-naka' }, markets)), 'Warehouses near Dewas Naka');
  assert.equal(heading(renderMarketBreak({ ...DEFAULT_FILTERS, city: 'Bhiwandi' }, markets)), 'Explore Nearby');
  assert.equal(heading(renderMarketBreak(DEFAULT_FILTERS, markets)), 'Explore Micromarkets');
});

test('part 4b: nearby micromarkets are the same city\'s pages, nearest first, then by listings, four at most', () => {
  const market = (slug, listings, ids, extra = {}) => ({ name: slug, slug, citySlug: 'bhiwandi', listingIds: ids, listings, hasPage: true, ...extra });
  const pins = new Map([
    [1, { latitude: 19.30, longitude: 73.06 }], [2, { latitude: 19.31, longitude: 73.07 }], // self
    [3, { latitude: 19.40, longitude: 73.20 }], // far
    [4, { latitude: 19.32, longitude: 73.08 }], // near
    [5, { latitude: 19.35, longitude: 73.12 }], // middle
    [6, { latitude: 0, longitude: 0 }], // no usable pin
  ]);
  const self = market('dapode', 6, [1, 2]);
  const all = [self, market('far', 30, [3]), market('near', 2, [4]), market('middle', 5, [5]), market('unpinned-big', 40, [6]),
    market('unpinned-small', 1, [99]), market('other-city', 50, [4], { citySlug: 'pune' }), market('no-page', 50, [4], { hasPage: false }),
    market('peb', 50, [4]), market('empty', 0, [4]), market('mankoli', 50, [4])];
  const live = path => finalPath(path) === path;
  assert.deepEqual(nearbyMicromarkets(self, all, pins, live).map(m => m.path.split('/').pop()), ['near', 'middle', 'far', 'unpinned-big']);
  // Without a pin of its own, by listing count.
  assert.deepEqual(nearbyMicromarkets(market('dapode', 6, [99]), all, pins, live).map(m => m.path.split('/').pop()),
    ['unpinned-big', 'far', 'middle', 'near']);
  assert.deepEqual(nearbyMicromarkets(self, [self], pins), []);
  assert.deepEqual(listingCentroid([1, 2, 6, 99], pins), { latitude: 19.305, longitude: 73.065 });
  assert.equal(listingCentroid([6], pins), null);
});

// ---- Part 4c: state pages -----------------------------------------------------

test('part 4c check: the state row is "Warehouses by city", every city by count, linking listing pages only', async () => {
  const listingCities = stateListingCities(
    [{ slug: 'nagpur' }, { slug: 'pune' }, { slug: 'mumbai' }, { slug: 'bhiwandi' }, { slug: 'yavatmal' }, { slug: 'pune' }, { slug: 'nowhere' }],
    [{ canonical: 'Pune', slug: 'pune', count: 56 }, { canonical: 'Bhiwandi', slug: 'bhiwandi', count: 50 }, { canonical: 'Nagpur', slug: 'nagpur', count: 26 },
      { canonical: 'Mumbai', slug: 'mumbai', count: 12 }, { canonical: 'Yavatmal', slug: 'yavatmal', count: 1 }],
    finalPath);
  assert.deepEqual(listingCities.map(c => `${c.name} ${c.listings}`), ['Pune 56', 'Bhiwandi 50', 'Nagpur 26', 'Mumbai 12', 'Yavatmal 1']);
  const spread = { min: 10, median: 20, max: 30 };
  const stats = { listings: 160, measured: 100, construction: [], flooring: [], fireNoc: 0, commercialClu: 0, rent: spread, size: spread };
  const overview = {
    content: { seoTitle: 'Maharashtra', metaDescription: 'Maharashtra', h1: 'Warehouses in Maharashtra', heroProse: 'Intro.', faqs: [], relatedBlogs: [] },
    stats, peers: [], editorial: { scope: 'state', name: 'Maharashtra', place: 'Maharashtra', path: '/overview/maharashtra',
      listingPath: '/listings/state/maharashtra', ancestors: [], up: null },
    stateOverview: { cities: [{ name: 'Pune', slug: 'pune', path: '/overview/maharashtra/pune', overview: true, listings: 56, rent: spread,
      sizeMedian: 10000, build: 'PEB', image: null }], otherCities: [], nearbyStates: [], marketImage: null, listingCities },
  };
  const doc = parse(await renderHub({ url: '/listings/state/maharashtra', type: 'state', canonical: 'Maharashtra', slug: 'maharashtra', totalItems: 160, overview }));
  const row = [...doc.querySelectorAll('[aria-label="Related pages"] dt')].find(dt => dt.textContent === 'Warehouses by city')?.parentElement;
  assert.ok(row, 'renamed row');
  assert.ok(![...doc.querySelectorAll('[aria-label="Related pages"] dt')].some(dt => dt.textContent === 'Cities'));
  const hrefs = [...row.querySelectorAll('a')].map(a => a.getAttribute('href'));
  for (const city of ['pune', 'bhiwandi', 'mumbai']) assert.ok(hrefs.includes(`/listings/city/${city}`), city);
  assert.ok(hrefs.every(href => href.startsWith('/listings/city/')), 'no /overview/ link in the row');
  assert.equal(row.querySelector('a').textContent, 'Pune56');
  // The city cards higher up keep their overview link.
  assert.ok(doc.querySelector('#listing-overview a[href="/overview/maharashtra/pune"]'));
});

test('part 4c: merged and unbuilt cities never get a chip', () => {
  const cities = stateListingCities([{ slug: 'goa' }, { slug: 'north-goa' }, { slug: 'panaji' }],
    [{ canonical: 'Goa', slug: 'goa', count: 2 }, { canonical: 'North Goa', slug: 'north-goa', count: 9 }, { canonical: 'Panaji', slug: 'panaji', count: 0 }], finalPath);
  assert.deepEqual(cities.map(c => c.path), ['/listings/city/north-goa']);
});

// ---- Part 4d: footer ------------------------------------------------------------

test('part 4d check: the footer keeps its groups but has no PEB/RCC or merged hub links', () => {
  const doc = parse(renderFooter());
  const hrefs = [...doc.querySelectorAll('a')].map(a => a.getAttribute('href'));
  assert.ok(!hrefs.some(href => /\/(peb|rcc)$/.test(href)), 'no /peb or /rcc links');
  for (const merged of Object.keys(redirects)) assert.ok(!hrefs.includes(merged), merged);
  const headings = [...doc.querySelectorAll('h3')].map(h => h.textContent);
  for (const kept of ['By City', 'By Micro-Market', 'By State']) assert.ok(headings.includes(kept), kept);
  assert.ok(!headings.some(h => /PEB|RCC/.test(h)));
  assert.ok(hrefs.includes('/listings/city/delhi'), 'Delhi keeps its surviving city page');
  assert.ok(hrefs.some(href => /^\/listings\/city\/[^/]+\/[^/]+$/.test(href)), 'micromarket group unchanged');
});

test('part 3a: backend comparison and nearby links to merged hubs render as their surviving pages, once', async () => {
  const spread = { min: 10, median: 20, max: 30 };
  const stats = { listings: 65, measured: 60, construction: [], flooring: [], fireNoc: 0, commercialClu: 0, rent: spread, size: spread,
    clearHeight: spread, docksMedian: 2, samples: { rent: 60 }, engineeredFloorShare: 50 };
  const overview = {
    content: { seoTitle: 'Gurugram', metaDescription: 'Gurugram', h1: 'Warehouses in Gurugram', heroProse: 'Intro.', faqs: [], relatedBlogs: [] },
    stats, editorial: { scope: 'city', name: 'Gurugram', place: 'Gurugram', path: '/overview/haryana/gurugram',
      listingPath: '/listings/city/gurugram', ancestors: [], up: null },
    peers: [{ name: 'Goa', slug: 'goa', path: '/listings/city/goa', medianRent: 30 }, { name: 'Gurugram', slug: 'gurugram', path: '/listings/city/gurugram', medianRent: 25, isSelf: true }],
    cityOverview: { segments: { large: stats, small: stats }, corridors: [], rentBySize: [], specsBySize: { large: stats, small: stats },
      micromarkets: [], nearbyLabel: 'Nearby cities', nearbyCities: [{ name: 'Delhi', slug: 'delhi', path: '/listings/state/delhi' },
        { name: 'Delhi', slug: 'delhi', path: '/listings/city/delhi' }, { name: 'Gurugram', slug: 'gurugram', path: '/listings/city/gurugram' }] },
  };
  const doc = parse(await renderHub({ url: '/listings/city/gurugram', type: 'city', canonical: 'Gurugram', slug: 'gurugram', totalItems: 65, overview }));
  const hrefs = [...doc.querySelectorAll('#listing-overview a')].map(a => a.getAttribute('href'));
  for (const merged of ['/listings/city/goa', '/listings/state/delhi']) assert.ok(!hrefs.includes(merged), merged);
  assert.ok(hrefs.includes('/listings/state/goa'), 'the Goa rent bar links the state page');
  const nearby = [...doc.querySelectorAll('[aria-label="Related pages"] dt')].find(dt => dt.textContent === 'Nearby cities').parentElement;
  assert.deepEqual([...nearby.querySelectorAll('a')].map(a => a.getAttribute('href')), ['/listings/city/delhi']);
});
