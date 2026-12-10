// Validate finalized HTML and serialized loader data against the published CMS snapshot.
// Run after the full production build, including catalogue finalization.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { hubPathsFromGeography, assertHubCoverage, assertHubPagination } from './lib/hub-metadata-coverage.mjs';
import { listingCanonicalPath, pageLinkItems } from '../src/lib/listingRoutes.mjs';
const repo = fileURLToPath(new URL('../', import.meta.url));
const repoRequire = createRequire(path.join(repo, 'package.json'));
const { JSDOM } = repoRequire('jsdom');
const { build } = repoRequire('esbuild');
const dist = path.join(repo, 'dist');
const json = async name => JSON.parse(await fs.readFile(path.join(dist, name), 'utf8'));

async function main() {
  const bundled = await build({
    stdin: { contents: `export { getLocationPageContent } from './src/data/locationPages';
      export { getMicromarketContent } from './src/data/micromarkets';
      export { CITIES, STATES, CITIES_BY_TYPE, STATES_BY_TYPE, MICROMARKETS } from './src/data/locations.generated';
      export { DEFAULT_PAGE_SIZE } from './src/lib/listingSearch';
      export { getListingHubCopy, fillListingCount } from './src/data/listingHubs';`, resolveDir: repo, loader: 'ts' },
    absWorkingDir: repo, bundle: true, write: false, platform: 'node', format: 'cjs',
    define: { '__DEV_SERVER__': 'false' },
  });
  const published = { exports: {} };
  new Function('require', 'module', 'exports', bundled.outputFiles[0].text)(repoRequire, published, published.exports);
  const manifest = await json('static-loader-data-manifest-stable.json');
  const report = await json('catalogue-build-report.json');
  const redirects = JSON.parse(await fs.readFile(path.join(repo, 'src/data/listingHubRedirects.json'), 'utf8'));
  const expectedPaths = hubPathsFromGeography(published.exports, redirects);
  const entries = assertHubCoverage(expectedPaths, manifest, report);
  const checks = [];
  let pages = 0;
  let cmsHubs = 0;
  let generatedHubs = 0;
  for (const entry of entries) {
    const payloadPath = manifest[entry.path];
    assert.ok(typeof payloadPath === 'string' && payloadPath.startsWith('static-loader-data/'));
    const payload = await json(payloadPath);
    const seed = Object.values(payload).find(value => value && typeof value.canonical === 'string' && value.summary && value.pagination);
    assert.ok(seed, `Missing location seed: ${entry.path}`);
    assertHubPagination(entry, seed.pagination, published.exports.DEFAULT_PAGE_SIZE);
    const content = seed.warehouseType ? undefined : seed.type === 'micromarket'
      ? published.exports.getMicromarketContent(seed.parentCity?.slug ?? '', seed.slug)
      : published.exports.getLocationPageContent(seed.type === 'state' ? 'STATE' : 'CITY', seed.slug);
    assert.deepEqual(seed.cmsMetadata, content ? JSON.parse(JSON.stringify({
      seoTitle: content.seoTitle, h1: content.h1, metaDescription: content.metaDescription,
    })) : undefined, `${entry.path}: published CMS metadata survives loader eligibility checks`);
    const hub = seed.warehouseType ? undefined : published.exports.getListingHubCopy(entry.path);
    const header = hub ?? content;
    const place = seed.type === 'micromarket' && seed.parentCity && seed.parentCity.canonical !== seed.canonical
      ? `${seed.canonical}, ${seed.parentCity.canonical}` : seed.canonical;
    const prefix = seed.warehouseType ? `${seed.warehouseType} Warehouses` : 'Warehouses';
    const expected = {
      title: header?.seoTitle?.trim() || (seed.warehouseType ? `${prefix} for Rent in ${place} | WareOnGo` : `Warehouses & Godowns for Rent in ${place} | WareOnGo`),
      heading: header?.h1?.trim() || `${prefix} for Rent in ${place}`,
      description: header?.metaDescription?.trim() ? published.exports.fillListingCount(header.metaDescription, seed.pagination.totalItems) : undefined,
    };
    if (header) cmsHubs++; else generatedHubs++;
    for (let page = 1; page <= entry.totalPages; page++) {
      const relative = path.join('__catalogue', entry.path, String(page), 'index.html');
      const html = await fs.readFile(path.join(dist, relative), 'utf8');
      const dom = new JSDOM(html);
      try {
        const doc = dom.window.document;
        assert.equal(doc.querySelectorAll('h1').length, 1, `${entry.path}: H1 count`);
        assert.equal(doc.querySelectorAll('title').length, 1, `${entry.path}: title count`);
        assert.equal(doc.querySelectorAll('meta[name="description"]').length, 1, `${entry.path}: description count`);
        assert.equal(doc.querySelector('title').textContent, expected.title, `${entry.path}: title`);
        const h1 = doc.querySelector('#location-title')?.textContent.trim();
        assert.equal(h1, expected.heading, `${entry.path}: H1`);
        const description = doc.querySelector('meta[name="description"]')?.content;
        assert.ok(description, `${entry.path}: missing description`);
        if (expected.description) assert.equal(description, expected.description, `${entry.path}: CMS description`);
        for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
          assert.equal(doc.querySelectorAll(selector).length, 1, `${entry.path}: social title count`);
          assert.equal(doc.querySelector(selector)?.content, expected.title, `${entry.path}: social title`);
        }
        for (const selector of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) {
          assert.equal(doc.querySelectorAll(selector).length, 1, `${entry.path}: social description count`);
          assert.equal(doc.querySelector(selector)?.content, description, `${entry.path}: social description`);
        }
        const collection = [...doc.querySelectorAll('script[type="application/ld+json"]')]
          .map(script => JSON.parse(script.textContent)).find(value => value['@type'] === 'CollectionPage');
        assert.ok(collection, `${entry.path}: missing CollectionPage`);
        assert.equal(collection.name, expected.heading, `${entry.path}: schema name`);
        assert.equal(collection.description, description, `${entry.path}: schema description`);
        const self = 'https://wareongo.com' + entry.path + (page > 1 ? '?page=' + page : '');
        // PEB/RCC pages (and their back pages) name their place page; the rest are their own canonical.
        const parent = listingCanonicalPath(entry.path);
        assert.equal(doc.querySelector('link[rel="canonical"]')?.href, parent ? 'https://wareongo.com' + parent : self, `${entry.path}: canonical`);
        assert.equal(collection.url, self, `${entry.path}: schema url`);
        assert.ok(!doc.querySelector('meta[name="robots"]')?.content.includes('noindex'), `${entry.path}: noindex regression`);
        // Every back page is reachable through real anchors, page one by its clean URL.
        const links = doc.querySelector('nav[data-listing-pages]');
        assert.equal(!!links, entry.totalPages > 1, `${entry.path}: page links`);
        if (links) {
          const expectedItems = pageLinkItems(page, entry.totalPages).filter(item => item !== 'gap' && item !== page);
          const hrefs = [...links.querySelectorAll('a')].map(a => a.getAttribute('href'));
          for (const target of expectedItems) {
            assert.ok(hrefs.includes(target === 1 ? entry.path : `${entry.path}?page=${target}`), `${entry.path}?page=${page}: link to page ${target}`);
          }
          assert.equal(links.querySelector('[aria-current="page"]')?.textContent, String(page), `${entry.path}?page=${page}: current page`);
          assert.ok(!hrefs.some(href => /[?&]page=1(?:&|$)/.test(href)), `${entry.path}: ?page=1 link`);
        }
        const schemaTypes = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent)['@type']);
        if (page > 1) {
          assert.ok(!schemaTypes.includes('FAQPage'), `${entry.path}?page=${page}: FAQ schema on a back page`);
          for (const selector of ['#listing-overview', '#listing-summary', '[data-listing-content-line]', '#listing-faq-title']) {
            assert.equal(doc.querySelector(selector), null, `${entry.path}?page=${page}: ${selector} on a back page`);
          }
        }
        pages++;
        if (pages % 100 === 0) console.log(`Validated ${pages} built hub pages`);
      } finally { dom.window.close(); }
    }
    checks.push({ path: entry.path, source: header ? 'CMS' : 'generated fallback', pages: entry.totalPages });
  }
  const coverage = { expectedHubs: expectedPaths.length, routeCoverageMatch: true, paginationCoverageMatch: true };
  const result = { checkedAt: new Date().toISOString(), cmsHubs, generatedHubs, pages, ...coverage,
    titleH1MetaSocialAndSchemaMatch: true, canonicalAndIndexingMatch: true, checks };
  await fs.writeFile(path.join(dist, 'cms-hub-metadata-report.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ cmsHubs, generatedHubs, pages, ...coverage, titleH1MetaSocialAndSchemaMatch: true, canonicalAndIndexingMatch: true }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
