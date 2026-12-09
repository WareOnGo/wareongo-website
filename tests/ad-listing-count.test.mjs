import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const { outputFiles } = await build({ entryPoints: ['src/lib/adListingCount.ts'], bundle: true, write: false, platform: 'node', format: 'esm' });
const { adListingText, adListingDescription } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
test('legacy counts and placeholders resolve to exact current stock while other figures survive', () => {
  assert.equal(adListingDescription('640+ warehouses and godowns, ₹14–₹250 per sq ft, within 4 hours.', 736, 'Bangalore'), '736 warehouses and godowns, ₹14–₹250 per sq ft, within 4 hours.');
  assert.equal(adListingText('{listings} listings; 60+ verified warehouses', 1001), '1,001 listings; 1,001 verified warehouses');
  assert.equal(adListingDescription('Explore our spaces.', 0, 'Hosur'), '0 warehouses in Hosur. Explore our spaces.');
  assert.equal(adListingDescription('Browse industrial sheds.', 17, 'Bangalore', true), '17 industrial sheds in Bangalore. Browse industrial sheds.');
  assert.equal(adListingDescription('Explore {listings} warehouses.', 59, 'Peenya'), 'Explore 59 warehouses.');
  assert.equal(adListingDescription('12 live warehouses, godowns and industrial sheds for rent.', 25, 'Nelamangala'), '25 live warehouses, godowns and industrial sheds for rent.');
  assert.equal(adListingDescription('Explore warehouses, godowns and sheds.', 12, 'Hosur'), '12 warehouses in Hosur. Explore warehouses, godowns and sheds.');
  assert.equal(adListingDescription('12 live, verified warehouses and godowns.', 13, 'Hyderabad'), '13 live, verified warehouses and godowns.');
});
test('missing or invalid counts do not fabricate inventory', () => {
  for (const count of [undefined, -1, NaN, 1.5]) assert.equal(adListingDescription('Explore our spaces.', count, 'Bangalore'), 'Explore our spaces.');
});
