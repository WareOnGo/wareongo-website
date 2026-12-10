import assert from 'node:assert/strict';
import { hubRedirectTarget } from '../../src/lib/listingRoutes.mjs';

const isHubPath = value => typeof value === 'string' && /^\/listings\/(?:city|state)\//.test(value);

/**
 * The inventory snapshot is independent of the SSG manifest and render report.
 * Merged hubs (`redirects`, src/data/listingHubRedirects.json) are not built.
 */
export function hubPathsFromGeography({ CITIES, STATES, CITIES_BY_TYPE, STATES_BY_TYPE, MICROMARKETS }, redirects = {}) {
  const paths = [
    ...CITIES.map(row => `/listings/city/${row.slug}`),
    ...STATES.map(row => `/listings/state/${row.slug}`),
    ...Object.entries(CITIES_BY_TYPE).flatMap(([type, rows]) => rows.map(row => `/listings/city/${row.slug}/${type.toLowerCase()}`)),
    ...Object.entries(STATES_BY_TYPE).flatMap(([type, rows]) => rows.map(row => `/listings/state/${row.slug}/${type.toLowerCase()}`)),
    ...MICROMARKETS.map(row => `/listings/city/${row.citySlug}/${row.slug}`),
  ].filter(route => !hubRedirectTarget(redirects, route));
  assert.equal(new Set(paths).size, paths.length, 'Duplicate hub routes in the inventory snapshot');
  return paths.sort();
}

function assertSamePaths(expected, actual, label) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  assert.equal(actualSet.size, actual.length, `${label}: duplicate hub routes`);
  const missing = expected.filter(route => !actualSet.has(route));
  const unexpected = actual.filter(route => !expectedSet.has(route));
  assert.ok(!missing.length && !unexpected.length,
    `${label}: hub coverage mismatch; missing ${missing.length} [${missing.slice(0, 8).join(', ')}], unexpected ${unexpected.length} [${unexpected.slice(0, 8).join(', ')}]`);
}

export function assertHubCoverage(expectedPaths, manifest, report) {
  assert.ok(manifest && typeof manifest === 'object' && !Array.isArray(manifest), 'Invalid loader manifest');
  assert.ok(Array.isArray(report?.pages), 'Invalid catalogue report');
  assert.ok(report.pages.every(entry => typeof entry?.path === 'string'), 'Invalid catalogue report path');
  const entries = report.pages.filter(entry => isHubPath(entry.path));
  assertSamePaths(expectedPaths, Object.keys(manifest).filter(isHubPath), 'Loader manifest');
  assertSamePaths(expectedPaths, entries.map(entry => entry.path), 'Catalogue report');
  for (const entry of entries) {
    assert.ok(Number.isSafeInteger(entry.totalItems) && entry.totalItems >= 0, `${entry.path}: invalid totalItems`);
    assert.ok(Number.isSafeInteger(entry.totalPages) && entry.totalPages >= 1, `${entry.path}: invalid totalPages`);
  }
  return entries;
}

export function assertHubPagination(entry, pagination, pageSize) {
  assert.ok(pagination && Number.isSafeInteger(pagination.totalItems) && pagination.totalItems >= 0,
    `${entry.path}: invalid loader pagination`);
  assert.equal(pagination.currentPage, 1, `${entry.path}: loader must seed the first page`);
  assert.equal(pagination.pageSize, pageSize, `${entry.path}: unexpected loader page size`);
  const pages = Math.max(1, Math.ceil(pagination.totalItems / pageSize));
  // An empty API result may describe zero pages; the static catalogue still has page one.
  assert.ok(pagination.totalPages === pages || (pagination.totalItems === 0 && pagination.totalPages === 0),
    `${entry.path}: loader totalPages disagrees with its item count`);
  assert.equal(entry.totalItems, pagination.totalItems, `${entry.path}: report totalItems disagrees with loader`);
  assert.equal(entry.totalPages, pages, `${entry.path}: incomplete pagination coverage`);
}
