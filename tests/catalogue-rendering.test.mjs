import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const { outputFiles } = await build({
  stdin: { contents: `
    import { renderToString } from 'react-dom/server';
    import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom/server';
    import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
    import { HelmetProvider } from 'react-helmet-async';
    import { AuthProvider } from './src/context/AuthContext';
    import { ListingsView } from './src/pages/Listings';
    import LocationListings from './src/pages/LocationListings';
    import EditorialLocationPage from './src/pages/EditorialLocationPage';
    import PageHead from './src/components/PageHead';
    import { transformWarehouseData } from './src/services/warehouseAPI';
    import { DEFAULT_FILTERS } from './src/lib/listingSearch';
    const warehouses = Array.from({ length: 21 }, (_, i) => transformWarehouseData({
      id: 79 - i, city: 'Bengaluru', state: 'Karnataka', warehouseType: 'PEB',
      address: 'Test warehouse', photos: [], totalSpaceSqft: [10000], micromarket: [],
    }));
    export async function renderGrid(url, withCustomHead = false) {
      const seed = { warehouses, seedSearch: 'page=2', fetchedAt: Date.now(),
        pagination: { currentPage: 2, pageSize: 21, totalPages: 5, totalItems: 100 } };
      const element = <AuthProvider><QueryClientProvider client={new QueryClient()}>
        <ListingsView initialData={seed} head={withCustomHead ? ({ warehouses, pagination }) =>
          <PageHead title="Fixture" description="Catalogue" path="/listings">
            <script type="application/ld+json">{JSON.stringify({ page: pagination.currentPage, ids: warehouses.map(w => w.id) })}</script>
          </PageHead> : undefined} />
      </QueryClientProvider></AuthProvider>;
      const handler = createStaticHandler([{ path: '*', element }]);
      const context = await handler.query(new Request('https://wareongo.com' + url));
      const helmet = {};
      const html = renderToString(<HelmetProvider context={helmet}><StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
      return { html, head: helmet.helmet.link.toString() + helmet.helmet.meta.toString() + helmet.helmet.script.toString() };
    }
    export async function renderLocation() {
      const seed = { type: 'city', canonical: 'Bengaluru', slug: 'bengaluru', warehouses,
        overviewPath: '/overview/karnataka/bengaluru',
        overviewFaqs: [{ q: 'Which sizes are available?', a: 'Compare the recorded floor areas before arranging a visit.' }],
      };
      const element = <AuthProvider><QueryClientProvider client={new QueryClient()}><LocationListings /></QueryClientProvider></AuthProvider>;
      const handler = createStaticHandler([{ path: '*', loader: () => seed, element }]);
      const context = await handler.query(new Request('https://wareongo.com/listings/city/bengaluru'));
      return renderToString(<HelmetProvider><StaticRouterProvider router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
    }
    export async function renderOverview(path, scope, search, contentOverride = {}) {
      const data = { warehouses, seedSearch: search,
        content: { seoTitle: 'Overview', metaDescription: 'Market overview', h1: 'Overview', heroProse: '', faqs: [], relatedBlogs: [], ...contentOverride },
        stats: { listings: warehouses.length, measured: 0, construction: [], flooring: [], fireNoc: 0, commercialClu: 0 },
        editorial: { path, scope, name: 'Market', place: 'Market', listingPath: '/listings', ancestors: [], up: null } };
      const handler = createStaticHandler([{ path: '*', element: <AuthProvider><EditorialLocationPage data={data}/></AuthProvider> }]);
      const context = await handler.query(new Request('https://wareongo.com' + path + (search ? '?' + search : '')));
      const helmet = {};
      const html = renderToString(<HelmetProvider context={helmet}><StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
      return { html, head: helmet.helmet.link.toString() + helmet.helmet.meta.toString() + helmet.helmet.script.toString() };
    }
    export async function renderEditorialListing(scope, search = '', contentOverride = {}, options = {}) {
      const basePath = scope === 'state' ? '/listings/state/karnataka' : '/listings/city/bengaluru' + (scope === 'micromarket' ? '/nelamangala' : '');
      const path = basePath + (options.warehouseType ? '/' + options.warehouseType.toLowerCase() : '');
      const overviewPath = '/overview/karnataka' + (scope === 'state' ? '' : '/bengaluru') + (scope === 'micromarket' ? '/nelamangala' : '');
      const spread = { min: 10, median: 20, max: 30 };
      const stats = { listings: 100, measured: 90, construction: [], flooring: [], fireNoc: 50, commercialClu: 40,
        size: { min: 1000, median: 10000, max: 50000 }, rent: spread, clearHeight: spread, docksMedian: 2,
        samples: { rent: 90 }, engineeredFloorShare: 50 };
      const photo = { url: 'https://pub-0123456789abcdef.r2.dev/hero.webp', alt: 'Editorial warehouse photograph', width: 1600, height: 1200 };
      const content = { seoTitle: 'Authored hub title', metaDescription: 'Authored hub description',
        h1: 'Authored location introduction', heroEyebrow: 'Authored eyebrow', heroProse: 'Authored introduction **with emphasis**.', heroImage: photo,
        marketHeading: 'Authored market heading', marketProse: 'Authored market explanation.', marketImage: { ...photo, alt: 'Editorial market photograph' },
        rentsHeading: 'Authored rent heading', rentsProse: 'Authored rental explanation.',
        specHeading: 'Authored specification heading', specProse: 'Authored specification explanation.',
        corridorHeading: 'Authored corridor heading', corridorProse: 'Authored corridor explanation.',
        complianceHeading: 'Authored compliance heading', complianceProse: 'Authored compliance explanation.',
        citiesHeading: 'Authored cities heading',
        faqs: [{ q: 'Authored FAQ question?', a: 'Authored FAQ **answer**.' }], relatedBlogs: [], ...contentOverride };
      const overview = { content, stats, peers: [{ name: 'Comparison market', path: '/listings/city/pune', medianRent: 25 }],
        editorial: { path: overviewPath, scope, name: 'Fixture market', place: 'Fixture market', listingPath: path, ancestors: [], up: null },
        cityOverview: scope === 'city' ? {
          segments: { large: stats, small: stats }, corridors: [], rentBySize: [{ ...stats, slug: 'large', label: 'Recorded size band' }],
          specsBySize: { large: stats, small: stats }, micromarkets: [], nearbyCities: [], nearbyLabel: 'Nearby cities',
        } : undefined,
        stateOverview: scope === 'state' ? { cities: [{ name: 'Chosen city', slug: 'bengaluru', path: '/listings/city/bengaluru',
          listings: 100, rent: spread, sizeMedian: 10000, build: 'PEB', image: { ...photo, alt: 'Chosen city photograph' } }],
          otherCities: ['Additional city'], nearbyStates: [], marketImage: null } : undefined,
      };
      const seed = { type: scope, canonical: 'Fixture market', slug: scope === 'state' ? 'karnataka' : scope === 'city' ? 'bengaluru' : 'nelamangala',
        parentCity: scope === 'micromarket' ? { canonical: 'Bengaluru', slug: 'bengaluru' } : undefined,
        warehouses, overview: options.withOverview === false ? undefined : overview, overviewPath,
        cmsMetadata: options.withMetadata === false ? undefined : options.cmsMetadata ?? {
          seoTitle: content.seoTitle, h1: content.h1, metaDescription: content.metaDescription,
        },
        warehouseType: options.warehouseType, seedSearch: search, fetchedAt: Date.now(),
        pagination: { currentPage: search.includes('page=2') ? 2 : 1, pageSize: 21, totalPages: 5, totalItems: 100 },
        filters: { ...DEFAULT_FILTERS, city: 'Bengaluru' },
        summary: { minSize: 1000, maxSize: 50000, cities: [] },
      };
      const element = <AuthProvider><QueryClientProvider client={new QueryClient()}><LocationListings /></QueryClientProvider></AuthProvider>;
      const handler = createStaticHandler([{ path: '*', loader: () => seed, element }]);
      const context = await handler.query(new Request('https://wareongo.com' + path + (search ? '?' + search : '')));
      const helmet = {};
      const html = renderToString(<HelmetProvider context={helmet}><StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
      return { html, path, head: helmet.helmet.title.toString() + helmet.helmet.link.toString() + helmet.helmet.meta.toString() + helmet.helmet.script.toString() };
    }
  `, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', loader: { '.css': 'empty' },
  alias: { 'react-helmet-async': './node_modules/react-helmet-async/lib/index.esm.js' },
  // This suite exercises editorial fallback; approved header precedence is covered in listing-hubs.test.mjs.
  plugins: [{ name: 'no-approved-headers', setup(b) {
    b.onLoad({ filter: /listingHubs\.generated\.ts$/ }, () => ({ contents: 'export const listingHubs = [];', loader: 'ts' }));
  } }],
  define: { 'process.env.NODE_ENV': '"production"', '__DEV_SERVER__': 'false',
    'import.meta.env': JSON.stringify({ SSR: true, PROD: false, DEV: false }) },
});

test('category metadata receives the same visible result page as the cards', async () => {
  const { head } = await compiled.exports.renderGrid('/listings?page=2', true);
  assert.match(head, /"page":2,"ids":\[79,78,77/);
});
const compiled = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);

test('page two static HTML contains page two cards and a self canonical', async () => {
  const { html, head } = await compiled.exports.renderGrid('/listings?page=2');
  assert.match(html, /21 warehouses shown on page 2/);
  assert.match(html, /href="\/warehouse\/[^" ]+-79"/);
  assert.match(head, /rel="canonical" href="https:\/\/wareongo.com\/listings\?page=2"/);
  assert.doesNotMatch(head, /name="robots" content="noindex/);
});

test('filter permutations have an explicit noindex and clean category canonical', async () => {
  const { head } = await compiled.exports.renderGrid('/listings?city=Bengaluru&type=PEB&fire=yes&page=2');
  assert.match(head, /name="robots" content="noindex,follow"/);
  assert.match(head, /rel="canonical" href="https:\/\/wareongo.com\/listings"/);
});

test('state, city and micromarket overviews render noindex metadata on every page', async () => {
  for (const [scope, path] of [
    ['state', '/overview/karnataka'],
    ['city', '/overview/karnataka/bengaluru'],
    ['micromarket', '/overview/karnataka/bengaluru/nelamangala'],
  ]) {
    for (const search of ['', 'page=2']) {
      const { html, head } = await compiled.exports.renderOverview(path, scope, search);
      assert.match(html, /id="editorial-title"/);
      assert.match(head, /name="robots" content="noindex,follow"/);
      assert.ok(head.includes(`rel="canonical" href="https://wareongo.com${path}${search ? '?' + search : ''}"`));
    }
  }
});

test('overview FAQ answers and crawlable page links are in the initial HTML below listings', async () => {
  const html = await compiled.exports.renderLocation();
  assert.match(html, /Which sizes are available\?/);
  assert.match(html, /Compare the recorded floor areas before arranging a visit\./);
  assert.match(html, /aria-expanded="false"/);
  assert.ok(html.indexOf('id="listing-faq-title"') > html.lastIndexOf('data-warehouse-card='));
  assert.match(html, /href="\/overview\/karnataka\/bengaluru"/);
  const { html: page } = await compiled.exports.renderGrid('/listings?page=2');
  const dom = new JSDOM(page);
  const nextPage = dom.window.document.querySelector('[data-testid="listings-load-more"] a');
  assert.equal(nextPage?.textContent, 'Load more warehouses');
  assert.equal(nextPage?.getAttribute('href'), '/listings?page=3');
  dom.window.close();
});

test('complete editorial content is in initial listing HTML below the grid on page one, and only there', async () => {
  for (const scope of ['state', 'city', 'micromarket']) {
    for (const search of ['', 'page=2']) {
      const { html, head, path } = await compiled.exports.renderEditorialListing(scope, search);
      const dom = new JSDOM('<!doctype html><html><head>' + head + '</head><body>' + html + '</body></html>');
      const doc = dom.window.document;
      if (search) {
        // Back pages: heading, breadcrumb, filters, listings and page links only (listing hub brief, part 1).
        assert.equal(doc.querySelector('#listing-overview'), null, scope);
        assert.equal(doc.querySelector('#listing-summary'), null, scope);
        assert.equal(doc.querySelector('[aria-label="Related pages"]'), null, scope);
        // Visible text only: the router's hydration JSON still carries the overview for client navigation to page one.
        const visible = doc.body.cloneNode(true);
        visible.querySelectorAll('script').forEach(node => node.remove());
        for (const copy of ['Authored eyebrow', 'Authored introduction', 'Authored market explanation.', 'Authored rental explanation.',
          'Authored FAQ question?', 'Authored FAQ answer.', 'Comparison market', 'Frequently Asked Questions', 'verified warehouses available']) {
          assert.ok(!visible.textContent.includes(copy), scope + ': ' + copy);
        }
        assert.equal(doc.querySelector('#location-title').textContent, 'Authored location introduction');
        assert.equal(doc.querySelectorAll('[data-warehouse-card]').length, 21);
        assert.ok(doc.querySelector('nav[aria-label="Breadcrumb"], nav[aria-label="breadcrumb"], [data-analytics-section="breadcrumbs"], ol'));
        const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
        assert.equal(schema.filter(data => data['@type'] === 'FAQPage').length, 0, scope);
        assert.equal(schema.filter(data => data['@type'] === 'CollectionPage').length, 1, scope);
        assert.equal(doc.querySelector('link[rel="canonical"]').href, 'https://wareongo.com' + path + '?page=2');
        assert.equal(doc.querySelectorAll('meta[name="robots"][content*="noindex"]').length, 0);
        const pages = doc.querySelector('nav[data-listing-pages]');
        assert.ok(pages.querySelector(`a[href="${path}"]`), 'page one is the clean URL');
        assert.equal(pages.querySelector('[aria-current="page"]').textContent, '2');
        dom.window.close();
        continue;
      }
      const footer = doc.querySelector('#listing-overview');
      assert.ok(footer, scope);
      for (const copy of ['Authored location introduction', 'Authored eyebrow', 'Authored introduction with emphasis.',
        'Authored market heading', 'Authored market explanation.', 'Authored rent heading', 'Authored rental explanation.',
        'Authored specification heading', 'Authored specification explanation.', 'Authored FAQ question?', 'Authored FAQ answer.', 'Comparison market']) {
        assert.ok(footer.textContent.includes(copy), scope + ': ' + copy);
      }
      assert.ok(html.indexOf('id="listing-overview"') > html.lastIndexOf('data-warehouse-card='));
      assert.equal(doc.querySelectorAll('[data-warehouse-card]').length, 21, 'one result grid');
      assert.equal(doc.querySelectorAll('h1').length, 1);
      assert.equal(doc.querySelectorAll('main').length, 1);
      assert.equal(footer.querySelector('#listing-overview-title').tagName, 'H2');
      assert.equal(footer.querySelector('img[alt="Editorial warehouse photograph"]').getAttribute('loading'), 'lazy');
      assert.ok(footer.querySelector('img[alt="Editorial market photograph"]'));
      assert.equal(doc.querySelector('a[href="#listing-overview"]'), null);
      const summary = doc.querySelector('#listing-summary');
      assert.equal(doc.querySelectorAll('#listing-summary').length, 1);
      assert.match(summary.textContent, /100 verified warehouses available for rent in Fixture market, ranging from 1,000 to 50,000 sqft/);
      assert.ok(html.indexOf('id="listing-summary"') > html.lastIndexOf('data-warehouse-card='));
      assert.ok(html.indexOf('id="listing-summary"') < html.indexOf('id="listing-overview"'));
      assert.equal(doc.querySelector('#location-title').closest('header').querySelector('p'), null);
      assert.equal(doc.querySelectorAll('meta[name="robots"][content*="noindex"]').length, 0);
      assert.equal(doc.querySelector('link[rel="canonical"]').href, 'https://wareongo.com' + path + (search ? '?' + search : ''));
      assert.equal(doc.title, 'Authored hub title');
      assert.equal(doc.querySelector('#location-title').textContent, 'Authored location introduction');
      assert.equal(doc.querySelector('meta[name="description"]').content, 'Authored hub description');
      for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
        assert.equal(doc.querySelector(selector).content, 'Authored hub title');
      }
      for (const selector of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) {
        assert.equal(doc.querySelector(selector).content, 'Authored hub description');
      }
      const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
      assert.equal(schema.filter(data => data['@type'] === 'CollectionPage').length, 1);
      const collection = schema.find(data => data['@type'] === 'CollectionPage');
      assert.equal(collection.name, 'Authored location introduction');
      assert.equal(collection.description, 'Authored hub description');
      const faq = schema.find(data => data['@type'] === 'FAQPage');
      assert.equal(faq.mainEntity[0].acceptedAnswer.text, 'Authored FAQ answer.');
      if (scope !== 'micromarket') assert.ok(footer.textContent.includes('Authored compliance explanation.'));
      if (scope === 'city') {
        assert.ok(footer.textContent.includes('Authored corridor explanation.'));
        assert.ok(footer.querySelector('.city-corridor-panel'));
        assert.ok(footer.querySelector('.city-rent-table'));
        assert.ok(footer.querySelector('.city-spec-comparison'));
      }
      if (scope === 'state') {
        assert.ok(footer.textContent.includes('Authored cities heading'));
        assert.ok(footer.textContent.includes('Chosen city'));
        assert.ok(footer.textContent.includes('Additional city'));
        assert.ok(footer.querySelector('img[alt="Chosen city photograph"]'));
      }
      dom.window.close();
    }
  }
});

const ACCESS_ROWS = [
  { point: 'Ring road / expressway', nearest: 'Outer Ring Road', distance: 'under 1 km', why: 'Moving around the city' },
  { point: 'National highway', nearest: 'NH-48 (Tumkur Road)', distance: 'about 2.5 km', why: 'Line-haul freight' },
  { point: 'Airport', nearest: 'Kempegowda International Airport', distance: 'about 37 km', why: 'Air cargo' },
];
const ACCESS_CAPTION = 'Straight-line distance from the centre of the micromarket to the nearest of each. Map data © OpenStreetMap contributors.';

async function editorialFooter(scope, content, render = 'listing') {
  const { html, head } = render === 'listing'
    ? await compiled.exports.renderEditorialListing(scope, '', content)
    : await compiled.exports.renderOverview('/overview/karnataka/bengaluru/nelamangala', scope, '', content);
  const dom = new JSDOM('<!doctype html><html><head>' + head + '</head><body>' + html + '</body></html>');
  const doc = dom.window.document;
  const number = id => doc.querySelector(`section#${id} header span`)?.textContent;
  return { dom, doc, html, number, access: doc.querySelector('section#access') };
}

test('micromarket access section renders between market and rent with rows in authored order and a visible caption', async () => {
  const { dom, doc, html, number, access } = await editorialFooter('micromarket', {
    accessProse: 'Trucks reach **NH-48** without crossing the centre.', accessRows: ACCESS_ROWS, accessCaption: ACCESS_CAPTION,
  });
  assert.ok(access);
  assert.equal(access.getAttribute('data-analytics-section'), 'access');
  assert.equal(access.querySelector('h2').textContent, 'Access and Connectivity in Fixture market');
  assert.equal(access.querySelectorAll('header span')[1].textContent, 'Access');
  assert.deepEqual([number('market'), number('access'), number('rents'), number('specification'), number('faq')], ['01', '02', '03', '04', '05']);
  assert.ok(html.indexOf('id="market"') < html.indexOf('id="access"') && html.indexOf('id="access"') < html.indexOf('id="rents"'));
  assert.equal(access.querySelector('p strong, p b')?.textContent, 'NH-48');
  const table = access.querySelector('.ui-panel table.ui-table');
  assert.deepEqual([...table.querySelectorAll('thead th')].map(th => th.textContent), ['Access point', 'Nearest', 'Distance', 'Why it matters']);
  assert.deepEqual([...table.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(cell => cell.textContent)),
    ACCESS_ROWS.map(row => [row.point, row.nearest, row.distance, row.why]));
  assert.ok([...table.querySelectorAll('tbody tr')].every(tr => tr.firstElementChild.matches('th[scope="row"]')));
  assert.equal(table.querySelector('caption').textContent, ACCESS_CAPTION);
  assert.equal(table.querySelector('caption').classList.contains('sr-only'), false);
  assert.equal(table.firstElementChild.tagName, 'CAPTION');
  dom.window.close();
});

test('access section renders prose alone, rows alone, uses an authored heading and hides when empty', async () => {
  const proseOnly = await editorialFooter('micromarket', { accessHeading: 'Getting to Fixture Market', accessProse: 'The ring road is close.' });
  assert.equal(proseOnly.access.querySelector('h2').textContent, 'Getting to Fixture Market');
  assert.ok(proseOnly.access.textContent.includes('The ring road is close.'));
  assert.equal(proseOnly.access.querySelector('table'), null);
  proseOnly.dom.window.close();

  const rowsOnly = await editorialFooter('micromarket', { accessRows: ACCESS_ROWS, accessCaption: null });
  assert.equal(rowsOnly.access.querySelector('p'), null);
  assert.equal(rowsOnly.access.querySelectorAll('tbody tr').length, 3);
  assert.equal(rowsOnly.access.querySelector('caption'), null);
  rowsOnly.dom.window.close();

  for (const empty of [{}, { accessProse: null, accessRows: null }, { accessHeading: 'Orphan heading', accessRows: [], accessCaption: ACCESS_CAPTION }]) {
    const page = await editorialFooter('micromarket', empty);
    assert.equal(page.access, null, JSON.stringify(empty));
    assert.equal([...page.doc.querySelectorAll('h2')].some(h => h.textContent.includes('Orphan heading')), false);
    assert.deepEqual([page.number('market'), page.number('rents'), page.number('specification')], ['01', '02', '03']);
    page.dom.window.close();
  }
});

test('access section reaches the overview page and never renders on city or state pages', async () => {
  const overview = await editorialFooter('micromarket', { marketProse: 'Market copy.', accessRows: ACCESS_ROWS }, 'overview');
  assert.ok(overview.access);
  assert.deepEqual([overview.number('market'), overview.number('access')], ['02', '03']);
  overview.dom.window.close();
  for (const scope of ['city', 'state']) {
    const page = await editorialFooter(scope, {});
    assert.equal(page.access, null, scope);
    page.dom.window.close();
  }
  const state = await editorialFooter('state', { accessProse: 'Not for states.', accessRows: ACCESS_ROWS });
  assert.equal(state.access, null);
  state.dom.window.close();
});

function metadataDocument({ html, head }) {
  return new JSDOM('<!doctype html><html><head>' + head + '</head><body>' + html + '</body></html>');
}

test('published CMS metadata renders even when the editorial overview is unavailable', async () => {
  const cmsMetadata = { seoTitle: 'Published title without overview', h1: 'Published heading without overview', metaDescription: 'Published description without overview' };
  for (const scope of ['city', 'state', 'micromarket']) {
    const dom = metadataDocument(await compiled.exports.renderEditorialListing(scope, '', {}, { withOverview: false, cmsMetadata }));
    const doc = dom.window.document;
    assert.equal(doc.title, cmsMetadata.seoTitle);
    assert.equal(doc.querySelector('#location-title').textContent, cmsMetadata.h1);
    assert.equal(doc.querySelector('meta[name="description"]').content, cmsMetadata.metaDescription);
    assert.equal(doc.querySelector('#listing-overview'), null);
    dom.window.close();
  }
});

test('hubs without published CMS content keep generated metadata on every location scope', async () => {
  for (const scope of ['city', 'state', 'micromarket']) {
    const result = await compiled.exports.renderEditorialListing(scope, '', {}, { withOverview: false, withMetadata: false });
    const dom = metadataDocument(result);
    const doc = dom.window.document;
    const place = scope === 'micromarket' ? 'Fixture market, Bengaluru' : 'Fixture market';
    assert.equal(doc.title, `Warehouses & Godowns for Rent in ${place} | WareOnGo`);
    assert.equal(doc.querySelector('#location-title').textContent, `Warehouses for Rent in ${place}`);
    assert.ok(doc.querySelector('meta[name="description"]').content.startsWith(`100 verified warehouses for rent in ${place}, 1,000 to 50,000 sqft.`));
    assert.equal(doc.querySelector('#listing-overview'), null);
    dom.window.close();
  }
});

test('older loader payloads still resolve metadata from their published overview', async () => {
  for (const scope of ['city', 'state', 'micromarket']) {
    const dom = metadataDocument(await compiled.exports.renderEditorialListing(scope, 'page=2', {}, { withMetadata: false }));
    try {
      assert.equal(dom.window.document.title, 'Authored hub title');
      assert.equal(dom.window.document.querySelector('#location-title').textContent, 'Authored location introduction');
      assert.equal(dom.window.document.querySelector('meta[name="description"]').content, 'Authored hub description');
    } finally { dom.window.close(); }
  }
});

test('CMS metadata precedence, fallbacks, escaping and indexing survive 70 adversarial cases', async () => {
  const preferred = { seoTitle: 'Preferred CMS title', h1: 'Preferred CMS heading', metaDescription: 'Preferred CMS description' };
  let cases = 0;
  async function check(scope, search, cmsMetadata, options = {}) {
    // The overview deliberately carries different text from cmsMetadata.
    const result = await compiled.exports.renderEditorialListing(scope, search, {}, { ...options, cmsMetadata });
    const dom = metadataDocument(result);
    try {
      const doc = dom.window.document;
      const type = options.warehouseType;
      const place = scope === 'micromarket' ? 'Fixture market, Bengaluru' : 'Fixture market';
      const generatedTitle = `${type ? type + ' Warehouses' : 'Warehouses & Godowns'} for Rent in ${place} | WareOnGo`;
      const generatedHeading = `${type ? type + ' ' : ''}Warehouses for Rent in ${place}`;
      const title = type ? generatedTitle : cmsMetadata.seoTitle?.trim() || generatedTitle;
      const heading = type ? generatedHeading : cmsMetadata.h1?.trim() || generatedHeading;
      const description = doc.querySelector('meta[name="description"]').content;
      assert.equal(doc.title, title);
      assert.equal(doc.querySelector('#location-title').textContent, heading);
      for (const selector of ['h1', 'title', 'meta[name="description"]']) assert.equal(doc.querySelectorAll(selector).length, 1);
      if (!type && cmsMetadata.metaDescription?.trim()) assert.equal(description, cmsMetadata.metaDescription.trim());
      else assert.ok(description.startsWith(`100 verified ${type ? type + ' ' : ''}warehouses for rent in ${place}`));
      for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) assert.equal(doc.querySelector(selector).content, title);
      for (const selector of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) assert.equal(doc.querySelector(selector).content, description);
      const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
        .map(script => JSON.parse(script.textContent)).find(value => value['@type'] === 'CollectionPage');
      assert.equal(schema.name, heading);
      assert.equal(schema.description, description);
      assert.equal(doc.querySelector('#cms-breakout'), null);
      const filtered = search.includes('fire=');
      assert.equal(!!doc.querySelector('meta[name="robots"][content*="noindex"]'), filtered);
      const self = 'https://wareongo.com' + result.path + (!filtered && search ? '?' + search : '');
      // PEB/RCC pages and their back pages name the parent's page one; the schema still describes this page.
      const canonical = type ? 'https://wareongo.com' + result.path.replace(/\/(peb|rcc)$/, '') : self;
      assert.equal(doc.querySelector('link[rel="canonical"]').href, canonical);
      assert.equal(schema.url, self);
      cases++;
    } finally { dom.window.close(); }
  }
  for (const scope of ['city', 'state', 'micromarket']) {
    for (const search of ['', 'page=2', 'fire=yes&page=2']) {
      await check(scope, search, preferred);
      await check(scope, search, preferred, { withOverview: false });
    }
    for (const field of Object.keys(preferred)) for (const blank of ['', '   ', null, undefined]) {
      await check(scope, '', { ...preferred, [field]: blank });
    }
    for (const text of ['</title><script id="cms-breakout">alert(1)</script>', '</script><script id="cms-breakout">alert(1)</script>',
      '\"/><img id="cms-breakout" src=x onerror=alert(1)>', '  Storage & logistics: "A+B"  ']) {
      await check(scope, '', { seoTitle: text, h1: text, metaDescription: text });
    }
    if (scope !== 'micromarket') for (const warehouseType of ['PEB', 'RCC']) await check(scope, 'page=2', preferred, { warehouseType });
  }
  assert.equal(cases, 70);
});

test('each blank CMS metadata field falls back without discarding the other authored fields', async () => {
  const defaults = { seoTitle: 'Authored hub title', h1: 'Authored location introduction', metaDescription: 'Authored hub description' };
  const fallbacks = {
    seoTitle: 'Warehouses & Godowns for Rent in Fixture market | WareOnGo',
    h1: 'Warehouses for Rent in Fixture market',
    metaDescription: '100 verified warehouses for rent in Fixture market, 1,000 to 50,000 sqft. Transparent pricing, curated shortlist in 4 hours. Also listed as godowns for rent in Fixture market.',
  };
  for (const field of Object.keys(defaults)) for (const blank of ['', '   ', null]) {
    const dom = metadataDocument(await compiled.exports.renderEditorialListing('city', '', { [field]: blank }));
    const doc = dom.window.document;
    const expected = { ...defaults, [field]: fallbacks[field] };
    assert.equal(doc.title, expected.seoTitle);
    assert.equal(doc.querySelector('#location-title').textContent, expected.h1);
    assert.equal(doc.querySelector('meta[name="description"]').content, expected.metaDescription);
    const collection = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map(node => JSON.parse(node.textContent)).find(data => data['@type'] === 'CollectionPage');
    assert.equal(collection.name, expected.h1);
    assert.equal(collection.description, expected.metaDescription);
    dom.window.close();
  }
});

test('PEB and RCC variants keep type-specific metadata even when base CMS copy is present', async () => {
  for (const scope of ['city', 'state']) for (const warehouseType of ['PEB', 'RCC']) {
    const dom = metadataDocument(await compiled.exports.renderEditorialListing(scope, '', {}, { warehouseType }));
    const doc = dom.window.document;
    assert.equal(doc.title, `${warehouseType} Warehouses for Rent in Fixture market | WareOnGo`);
    assert.equal(doc.querySelector('#location-title').textContent, `${warehouseType} Warehouses for Rent in Fixture market`);
    assert.ok(doc.querySelector('meta[name="description"]').content.startsWith(`100 verified ${warehouseType} warehouses for rent in Fixture market`));
    assert.equal(doc.querySelector('link[rel="canonical"]').href,
      'https://wareongo.com' + (scope === 'city' ? '/listings/city/bengaluru' : '/listings/state/karnataka'));
    dom.window.close();
  }
});

test('CMS text cannot close a structured-data script or inject markup into listing and overview HTML', async () => {
  const text = '</script><script id=editorial-breakout>null</script>';
  const content = { seoTitle: text, h1: text, metaDescription: text, faqs: [{ q: text, a: text }] };
  for (const result of await Promise.all([
    compiled.exports.renderEditorialListing('micromarket', '', content),
    compiled.exports.renderOverview('/overview/karnataka/bengaluru/nelamangala', 'micromarket', '', content),
  ])) {
    const dom = new JSDOM('<!doctype html><html><head>' + result.head + '</head><body>' + result.html + '</body></html>');
    const doc = dom.window.document;
    assert.equal(doc.querySelector('#editorial-breakout'), null);
    const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent));
    assert.equal(schema.find(data => data['@type'] === 'CollectionPage').name, text);
    assert.equal(schema.find(data => data['@type'] === 'CollectionPage').description, text);
    assert.equal(schema.find(data => data['@type'] === 'FAQPage').mainEntity[0].acceptedAnswer.text, text);
    assert.ok(doc.body.textContent.includes(text), 'the authored text remains available to readers');
    dom.window.close();
  }
});
