import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/lib/inventoryPlaceholders.ts';`, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}', '__DEV_SERVER__': 'true' },
});
const compiled = { exports: {} };
new Function('module', 'exports', outputFiles[0].text)(compiled, compiled.exports);
const { fillPageCopy, rentRangeLabel } = compiled.exports;

const listing = (price, warehouseType = 'PEB') => ({ price, warehouseType });
const rentFaq = { q: 'What is the rent?', a: 'Warehouses listed for lease in Waluj ask {rent} per sq ft a month. Moderate, with a narrow spread.' };
const content = { metaDescription: '{listings} warehouses for rent in Waluj.', heroProse: 'No figures here.',
  faqs: [rentFaq, { q: 'Other?', a: 'Kept.' }], accessRows: [{ point: 'NH 52', nearest: 'Waluj', distance: '2 km', why: 'Freight' }] };

test('rent range is lowest +10% to highest +15%, rounded, from built listings with a parsed rate', () => {
  const listings = [listing(20), listing(24), listing(30), listing(38), listing(10, 'BTS'), listing(500, 'Land'), listing(null), listing(25.5)];
  assert.equal(rentRangeLabel(listings), 'Rs 22 to Rs 44');
  assert.equal(rentRangeLabel([listing(10), listing(10), listing(10), listing(10), listing(10)]), 'Rs 11 to Rs 12');
  assert.equal(rentRangeLabel([listing(20), listing(24), listing(30), listing(38), listing(null), listing(40, 'Build to suit')]), null);
});

test('both placeholders are filled from the page listings and nothing else changes', () => {
  const listings = Array.from({ length: 1234 }, (_, i) => listing(20 + (i % 20)));
  const filled = fillPageCopy(content, listings);
  assert.equal(filled.metaDescription, '1,234 warehouses for rent in Waluj.');
  assert.equal(filled.faqs[0].a, 'Warehouses listed for lease in Waluj ask Rs 22 to Rs 45 per sq ft a month. Moderate, with a narrow spread.');
  assert.deepEqual({ ...filled, metaDescription: undefined, faqs: undefined }, { ...content, metaDescription: undefined, faqs: undefined });
  assert.equal(content.faqs[0], rentFaq, 'the source copy is not mutated');
});

test('with fewer than five rated listings the rent sentence is dropped, and an emptied answer drops its FAQ', () => {
  const filled = fillPageCopy(content, [listing(20), listing(null), listing(30)]);
  assert.equal(filled.metaDescription, '3 warehouses for rent in Waluj.');
  assert.equal(filled.faqs[0].a, 'Moderate, with a narrow spread.');
  const only = fillPageCopy({ ...content, faqs: [{ q: 'Rent?', a: 'Ask {rent} per sq ft.' }, { q: 'Other?', a: 'Kept.' }] }, []);
  assert.deepEqual(only.faqs, [{ q: 'Other?', a: 'Kept.' }]);
});

test('listings renting under Rs 70,000 a month stay in the count and out of the rent range', () => {
  const big = price => ({ price, size: 20000, warehouseType: 'PEB' });
  const listings = [big(20), big(24), big(30), big(38), big(25), { price: 5, size: 12000, warehouseType: 'PEB' }];
  assert.equal(rentRangeLabel(listings), 'Rs 22 to Rs 44');
  // 68,000 a month is out; exactly 70,000 is in.
  assert.equal(rentRangeLabel([...listings.slice(0, 4), { price: 34, size: 2000, warehouseType: 'PEB' }]), null);
  assert.equal(rentRangeLabel([...listings.slice(0, 4), { price: 35, size: 2000, warehouseType: 'PEB' }]), 'Rs 22 to Rs 44');
  assert.equal(fillPageCopy(content, listings).metaDescription, '6 warehouses for rent in Waluj.');
});
