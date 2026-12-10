import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { hubPathsFromGeography, assertHubCoverage, assertHubPagination } from '../scripts/lib/hub-metadata-coverage.mjs';

const routes = ['/listings/city/delhi', '/listings/state/delhi', '/listings/city/bengaluru/nelamangala'];
const manifest = Object.fromEntries(routes.map(route => [route, 'static-loader-data/fixture.json']));
const pages = routes.map(path => ({ path, totalItems: 22, totalPages: 2 }));
const pagination = { currentPage: 1, pageSize: 21, totalItems: 22, totalPages: 2 };

test('expected coverage includes thin cities, states, construction variants and parent-scoped micromarkets', () => {
  assert.deepEqual(hubPathsFromGeography({
    CITIES: [{ slug: 'delhi', count: 1 }], STATES: [{ slug: 'delhi' }],
    CITIES_BY_TYPE: { PEB: [{ slug: 'delhi' }], RCC: [] }, STATES_BY_TYPE: { PEB: [], RCC: [{ slug: 'delhi' }] },
    MICROMARKETS: [{ citySlug: 'bengaluru', slug: 'industrial-area' }, { citySlug: 'hyderabad', slug: 'industrial-area' }],
  }), ['/listings/city/delhi', '/listings/state/delhi', '/listings/city/delhi/peb', '/listings/state/delhi/rcc',
    '/listings/city/bengaluru/industrial-area', '/listings/city/hyderabad/industrial-area'].sort());
});

test('merged hubs and their type pages are not expected to be built', () => {
  const geography = {
    CITIES: [{ slug: 'goa' }, { slug: 'delhi' }], STATES: [{ slug: 'goa' }, { slug: 'delhi' }],
    CITIES_BY_TYPE: { PEB: [{ slug: 'goa' }, { slug: 'delhi' }], RCC: [] }, STATES_BY_TYPE: { PEB: [{ slug: 'delhi' }], RCC: [] },
    MICROMARKETS: [{ citySlug: 'delhi', slug: 'bamnoli' }],
  };
  const redirects = { '/listings/city/goa': '/listings/state/goa', '/listings/city/goa/peb': '/listings/state/goa',
    '/listings/state/delhi': '/listings/city/delhi', '/listings/state/delhi/peb': '/listings/city/delhi/peb' };
  assert.deepEqual(hubPathsFromGeography(geography, redirects), ['/listings/city/delhi', '/listings/city/delhi/bamnoli',
    '/listings/city/delhi/peb', '/listings/state/goa']);
});

test('complete hub coverage accepts unrelated non-hub routes without depending on order', () => {
  const report = { pages: [...pages].reverse().concat({ path: '/overview/delhi', totalPages: 4 }) };
  assert.deepEqual(assertHubCoverage(routes, { ...manifest, '/': 'home.json' }, report), [...pages].reverse());
});

test('empty or truncated reports cannot pass against active inventory and the loader manifest', () => {
  for (const incomplete of [[], pages.slice(0, 1)]) {
    assert.throws(() => assertHubCoverage(routes, manifest, { pages: incomplete }), /Catalogue report: hub coverage mismatch/);
  }
  // Losing the same route from both generated outputs must still fail.
  const truncatedManifest = Object.fromEntries(Object.entries(manifest).slice(0, 1));
  assert.throws(() => assertHubCoverage(routes, truncatedManifest, { pages: pages.slice(0, 1) }), /Loader manifest: hub coverage mismatch/);
  assert.throws(() => assertHubCoverage(routes, {}, { pages: [] }), /Loader manifest: hub coverage mismatch/);
});

test('unexpected and duplicate hub routes cannot hide behind matching counts', () => {
  assert.throws(() => assertHubCoverage(routes, manifest, { pages: [pages[0], pages[0], pages[2]] }), /duplicate hub routes/);
  assert.throws(() => assertHubCoverage(routes, manifest, { pages: [...pages.slice(0, 2), { ...pages[2], path: '/listings/city/missing' }] }), /hub coverage mismatch/);
  assert.throws(() => assertHubCoverage(routes, { ...manifest, '/listings/city/missing': 'extra.json' }, { pages }), /hub coverage mismatch/);
});

test('report pagination must be positive integers and cover the loader inventory exactly', () => {
  assertHubPagination(pages[0], pagination, 21);
  for (const invalid of [0, -1, 1.5, '2', undefined]) {
    assert.throws(() => assertHubCoverage(routes, manifest, { pages: [{ ...pages[0], totalPages: invalid }, ...pages.slice(1)] }), /invalid totalPages/);
  }
  for (const totalPages of [1, 3]) assert.throws(() => assertHubPagination({ ...pages[0], totalPages }, pagination, 21), /pagination coverage/);
  assert.throws(() => assertHubPagination({ ...pages[0], totalItems: 21 }, pagination, 21), /report totalItems/);
  assert.throws(() => assertHubPagination(pages[0], { ...pagination, totalPages: 1 }, 21), /loader totalPages/);
  assert.throws(() => assertHubPagination(pages[0], { ...pagination, pageSize: 6 }, 21), /page size/);
  assert.throws(() => assertHubPagination(pages[0], { ...pagination, currentPage: 2 }, 21), /first page/);
  assertHubPagination({ ...pages[0], totalItems: 0, totalPages: 1 }, { ...pagination, totalItems: 0, totalPages: 0 }, 21);
});

test('the actual audit command rejects empty and truncated coverage before reporting success', async t => {
  const repo = fileURLToPath(new URL('../', import.meta.url));
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hub-audit-coverage-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  for (const name of ['scripts/lib', 'src/data', 'src/lib', 'dist']) await fs.mkdir(path.join(directory, name), { recursive: true });
  await fs.symlink(path.join(repo, 'node_modules'), path.join(directory, 'node_modules'), 'dir');
  for (const name of ['scripts/check-hub-metadata.mjs', 'scripts/lib/hub-metadata-coverage.mjs', 'src/lib/listingRoutes.mjs']) await fs.copyFile(path.join(repo, name), path.join(directory, name));
  await fs.writeFile(path.join(directory, 'src/data/listingHubRedirects.json'), '{}');
  await fs.writeFile(path.join(directory, 'src/data/locationPages.ts'), 'export const getLocationPageContent = () => undefined;');
  await fs.writeFile(path.join(directory, 'src/data/micromarkets.ts'), 'export const getMicromarketContent = () => undefined;');
  await fs.writeFile(path.join(directory, 'src/data/listingHubs.ts'), 'export const getListingHubCopy = () => undefined; export const fillListingCount = text => text;');
  await fs.writeFile(path.join(directory, 'src/lib/listingSearch.ts'), 'export const DEFAULT_PAGE_SIZE = 21;');
  await fs.writeFile(path.join(directory, 'src/data/locations.generated.ts'), `
    export const CITIES = [{ slug: 'delhi' }]; export const STATES = [{ slug: 'delhi' }];
    export const CITIES_BY_TYPE = { PEB: [], RCC: [] }; export const STATES_BY_TYPE = { PEB: [], RCC: [] };
    export const MICROMARKETS = [{ citySlug: 'bengaluru', slug: 'nelamangala' }];
  `);
  for (const [fixtureManifest, fixturePages, message] of [
    [manifest, [], /Catalogue report: hub coverage mismatch/],
    [manifest, pages.slice(0, 1), /Catalogue report: hub coverage mismatch/],
    [Object.fromEntries(Object.entries(manifest).slice(0, 1)), pages.slice(0, 1), /Loader manifest: hub coverage mismatch/],
    [manifest, [{ ...pages[0], totalPages: 0 }, ...pages.slice(1)], /invalid totalPages/],
  ]) {
    await fs.writeFile(path.join(directory, 'dist/static-loader-data-manifest-stable.json'), JSON.stringify(fixtureManifest));
    await fs.writeFile(path.join(directory, 'dist/catalogue-build-report.json'), JSON.stringify({ pages: fixturePages }));
    await assert.rejects(promisify(execFile)(process.execPath, [path.join(directory, 'scripts/check-hub-metadata.mjs')]), error => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, message);
      return true;
    });
    await assert.rejects(fs.access(path.join(directory, 'dist/cms-hub-metadata-report.json')));
  }
});
