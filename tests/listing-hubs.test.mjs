import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { createStaticRouting } from '../scripts/lib/static-routing.mjs';
import { validateListingHubs } from '../scripts/lib/listing-hubs.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: { contents: `
    export * from './src/data/listingHubs';
    export * from './src/lib/locationNavigation';
    export { listingHubRedirect } from './src/lib/listingHubRedirect';
    export { listingHubs } from './src/data/listingHubs.generated';
    import { createMemoryRouter, RouterProvider } from 'react-router-dom';
    import { renderToString } from 'react-dom/server';
    import { HelmetProvider } from 'react-helmet-async';
    import LocationListings from './src/pages/LocationListings';
    export const renderHub = (seed, path) => {
      const context = {};
      const html = renderToString(<HelmetProvider context={context}><RouterProvider router={createMemoryRouter([
      { id: 'hub', path: '*', loader: () => seed, element: <LocationListings /> }
      ], { initialEntries: [path], hydrationData: { loaderData: { hub: seed } } })} /></HelmetProvider>);
      return '<html><head>' + context.helmet.title.toString() + context.helmet.meta.toString() + context.helmet.script.toString()
        + '</head><body>' + html + '</body></html>';
    };
  `, resolveDir: root, loader: 'tsx' },
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  alias: { 'react-helmet-async': './node_modules/react-helmet-async/lib/index.esm.js' },
  define: { 'process.env.NODE_ENV': '"production"', __DEV_SERVER__: 'false', 'import.meta.env': '{"SSR":true}' },
  plugins: [{ name: 'isolate-hub-template', setup(b) {
    b.onResolve({ filter: /^\.\/Listings$/ }, args => args.importer.endsWith('LocationListings.tsx') ? { path: 'listings', namespace: 'fixture' } : undefined);
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({
      contents: 'const view = { firstPage: true }; const slot = value => typeof value === "function" ? value(view) : value;'
        + 'export const ListingsView = ({header,content,head,initialData}) => <>{head({...initialData,...view,search:"",pagination:{...initialData.pagination,totalItems:initialData.visibleTotal??initialData.pagination.totalItems}})}{slot(header)}{slot(content)}</>;',
      loader: 'tsx', resolveDir: root,
    }));
  } }],
});
const compiled = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const { renderHub, listingHubs, fillListingCount, listingHubFaqs, createLocationCatalogue, searchLocations, listingHubRedirect } = compiled.exports;

test('build input permits unpublished headers and rejects malformed copy before generating files', () => {
  assert.deepEqual(validateListingHubs([]), []);
  assert.equal(validateListingHubs(listingHubs), listingHubs);
  for (const malformed of [null, {}, [null], [listingHubs[0], listingHubs[0]],
    ...[{ name: undefined }, { seoTitle: {} }, { h1: ' ' }, { contentLine: null },
      { kind: 'unknown' }, { kind: 'STATE', path: '/listings/city/delhi' },
      { path: '/listings/state/-invalid' }, { alternateNames: [3] },
      { faqQuestion: 'Question?', faqAnswer: ' ' }].map(extra => [{ ...listingHubs[0], ...extra }]),
  ]) assert.throws(() => validateListingHubs(malformed), /listing header|Listing headers/);
});

const seedFor = hub => {
  const parts = hub.path.split('/');
  const micromarket = hub.kind === 'MICROMARKET';
  return { type: hub.kind.toLowerCase(), canonical: hub.name, slug: parts.at(-1),
    ...(micromarket ? { parentCity: { canonical: 'Parent City', slug: parts[3] } } : {}),
    warehouses: [], filters: {}, pagination: { currentPage: 1, totalItems: 1234, totalPages: 59, pageSize: 21 },
    summary: { minSize: null, maxSize: null, cities: [] },
    overviewFaqs: [{ q: 'Existing inventory question?', a: 'Existing inventory answer.' }],
  };
};

test('all 231 headers render exact copy, filled counts, visible FAQs and matching schema', () => {
  assert.equal(listingHubs.length, 231);
  for (const hub of listingHubs) {
    const dom = new JSDOM(renderHub(seedFor(hub), hub.path));
    const doc = dom.window.document;
    try {
      assert.equal(doc.querySelector('title').textContent, hub.seoTitle, hub.path);
      assert.equal(doc.querySelector('h1').textContent, hub.h1, hub.path);
      assert.equal(doc.querySelector('meta[name="description"]').content, hub.metaDescription.replaceAll('{listings}', '1,234'));
      assert.equal(doc.querySelector('[data-listing-content-line]')?.textContent ?? '', hub.contentLine);
      const schemas = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
      assert.deepEqual(schemas.find(s => s['@type'] === 'CollectionPage').alternateName,
        hub.alternateNames.length ? hub.alternateNames : [`Godowns for Rent in ${hub.name}`], hub.path);
      const faqs = schemas.find(s => s['@type'] === 'FAQPage').mainEntity;
      assert.ok(faqs.some(f => f.name === 'Existing inventory question?'));
      if (hub.faqQuestion) {
        assert.equal(faqs.filter(f => f.name === hub.faqQuestion).length, 1);
        assert.equal(faqs.find(f => f.name === hub.faqQuestion).acceptedAnswer.text, hub.faqAnswer);
        assert.ok(doc.body.textContent.includes(hub.faqQuestion));
        assert.ok(doc.body.textContent.includes(hub.faqAnswer));
      }
      assert.ok(!doc.querySelector('meta[name="description"]').content.includes('{listings}'));
    } finally { dom.window.close(); }
  }
});

test('alias FAQ replaces an existing matching question and leaves unrelated answers intact', () => {
  const hub = listingHubs.find(h => h.faqQuestion);
  const result = listingHubFaqs([{ q: hub.faqQuestion, a: 'Old answer' }, { q: 'Other?', a: 'Keep me' }], hub);
  assert.equal(result.length, 2);
  assert.equal(result.find(f => f.q === hub.faqQuestion).a, hub.faqAnswer);
  assert.equal(result.find(f => f.q === 'Other?').a, 'Keep me');
  assert.equal(fillListingCount('{listings} and {listings}', 123456), '1,23,456 and 1,23,456');
});

test('the meta count follows refreshed results and agrees with the collection schema', () => {
  const hub = listingHubs.find(h => h.path === '/listings/city/hyderabad/secunderabad');
  const dom = new JSDOM(renderHub({ ...seedFor(hub), visibleTotal: 7 }, hub.path));
  try {
    const doc = dom.window.document;
    const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent))
      .find(s => s['@type'] === 'CollectionPage');
    assert.equal(doc.querySelector('meta[name="description"]').content, hub.metaDescription.replaceAll('{listings}', '7'));
    assert.equal(schema.mainEntity.numberOfItems, 7);
    assert.equal(schema.description, doc.querySelector('meta[name="description"]').content);
  } finally { dom.window.close(); }
});

test('all 187 supplied aliases find their eligible page, including state/city duplicate names', () => {
  const source = { states: [], cities: [], micromarkets: [], cityMinListings: 3 };
  for (const hub of listingHubs) {
    const parts = hub.path.split('/');
    const item = { canonical: hub.name, slug: parts.at(-1), count: 10 };
    source[hub.kind === 'STATE' ? 'states' : hub.kind === 'CITY' ? 'cities' : 'micromarkets'].push(hub.kind === 'MICROMARKET'
      ? { ...item, parentCity: parts[3], citySlug: parts[3] } : item);
  }
  const catalogue = createLocationCatalogue(source);
  let count = 0;
  for (const hub of listingHubs) for (const alias of hub.alternateNames) {
    // A merged hub's aliases find the page that replaced it.
    const href = listingHubRedirect(hub.path) ?? hub.path;
    assert.ok(searchLocations(catalogue, alias).some(place => place.href === href), `${alias}: ${href}`);
    count++;
  }
  assert.equal(count, 187);
  assert.ok(searchLocations(catalogue, 'Secunderabad').some(p => p.href === '/listings/city/hyderabad/secunderabad'));
  assert.ok(searchLocations(catalogue, 'Sikandarabad').some(p => p.href === '/listings/city/hyderabad/secunderabad'));
  assert.equal(searchLocations(catalogue, 'Madras').length, 0);
  // Retired duplicates are not offered, and their names lead to the survivor.
  assert.ok(!searchLocations(catalogue, 'Delhi').some(p => p.href === '/listings/state/delhi'));
  assert.ok(searchLocations(catalogue, 'New Delhi').some(p => p.href === '/listings/city/delhi'));
  assert.ok(searchLocations(catalogue, 'Goa').some(p => p.href === '/listings/state/goa'));
  assert.ok(!searchLocations(catalogue, 'Goa').some(p => p.href === '/listings/city/goa'));
  assert.equal(searchLocations(catalogue, 'peb').length, 0);
});

test('every approved merge and the Secunderabad rename is a direct HTTP 301 preserving query strings', async () => {
  const config = JSON.parse(await fs.readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  const redirects = JSON.parse(await fs.readFile(new URL('../src/data/listingHubRedirects.json', import.meta.url), 'utf8'));
  const resolver = createStaticRouting(config, async path => path.endsWith('/secunderabad/1') ? path : null);
  // 25 locality merges and renames, plus the Goa, Chandigarh and Delhi duplicates (9 Dec 2026).
  assert.equal(Object.keys(redirects).length, 33);
  for (const [old, destination] of Object.entries(redirects)) {
    assert.ok(!redirects[destination]);
    const response = await resolver(new URL(`https://wareongo.com${old}?utm_source=test`));
    assert.equal(response.status, 301, old);
    assert.equal(response.headers.location, `${destination}?utm_source=test`);
    assert.equal(listingHubRedirect(old, '?utm_source=test'), response.headers.location);
  }
  assert.equal(redirects['/listings/city/hyderabad/sikandarabad'], '/listings/city/hyderabad/secunderabad');
  for (const type of ['peb', 'rcc']) {
    const response = await resolver(new URL(`https://wareongo.com/listings/city/chhatrapati-sambhajinagar--aurangabad/${type}?page=2`));
    assert.equal(response.status, 301);
    assert.equal(response.headers.location, `/listings/city/aurangabad/${type}?page=2`);
    assert.equal(listingHubRedirect(`/listings/city/chhatrapati-sambhajinagar--aurangabad/${type}`, '?page=2'), response.headers.location);
  }
  assert.equal(listingHubRedirect('/listings/city/aurangabad'), undefined);
  assert.equal(listingHubRedirect('/listings/city/hyderabad/secunderabad'), undefined);
});
