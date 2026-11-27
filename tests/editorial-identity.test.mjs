import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditPublishedEditorialKeys } from '../scripts/lib/editorial-identity.mjs';

test('city/state identities stay distinct and do not depend on overview eligibility', () => {
  const pages = [{ kind: 'CITY', slug: 'delhi' }, { kind: 'STATE', slug: 'delhi' }];
  assert.deepEqual(auditPublishedEditorialKeys(pages, pages.map(page => ({ ...page, hasPage: false, listings: 1 })), 'location'), { matched: 2, unavailable: [] });
});

test('published micromarkets require their actual parent, even when the slug has a unique match', () => {
  assert.throws(() => auditPublishedEditorialKeys([{ citySlug: 'kolar', slug: 'narsapura' }],
    [{ citySlug: 'bengaluru', slug: 'narsapura' }], 'micromarket'), /kolar\/narsapura.*bengaluru\/narsapura/);
});

test('a shared micromarket slug never borrows content from another parent', () => {
  const geography = [{ citySlug: 'bengaluru', slug: 'industrial-area' }, { citySlug: 'hyderabad', slug: 'industrial-area' }];
  assert.deepEqual(auditPublishedEditorialKeys(geography, geography, 'micromarket'), { matched: 2, unavailable: [] });
  assert.throws(() => auditPublishedEditorialKeys([{ citySlug: 'pune', slug: 'industrial-area' }], geography, 'micromarket'), /pune\/industrial-area.*bengaluru\/industrial-area.*hyderabad\/industrial-area/);
});

test('absent inventory is reported without rejecting an otherwise valid build', () => {
  assert.deepEqual(auditPublishedEditorialKeys([{ kind: 'CITY', slug: 'retired-city' }], [], 'location'), { matched: 0, unavailable: ['CITY/retired-city'] });
  assert.deepEqual(auditPublishedEditorialKeys([{ citySlug: 'bengaluru', slug: 'empty-market' }], [], 'micromarket'), { matched: 0, unavailable: ['bengaluru/empty-market'] });
  assert.deepEqual(auditPublishedEditorialKeys([], [], 'location'), { matched: 0, unavailable: [] });
});

test('duplicate and malformed CMS keys fail instead of silently choosing a record', () => {
  for (const [scope, page] of [['location', { kind: 'CITY', slug: 'bengaluru' }], ['micromarket', { citySlug: 'bengaluru', slug: 'nelamangala' }]]) {
    assert.throws(() => auditPublishedEditorialKeys([page, page], [page], scope), /Duplicate published/);
    assert.throws(() => auditPublishedEditorialKeys([{ ...page, slug: 'Bengaluru / area' }], [], scope), /Invalid published/);
  }
  assert.throws(() => auditPublishedEditorialKeys([null], [], 'location'), /Invalid published/);
  assert.throws(() => auditPublishedEditorialKeys([{ kind: 'CITY', slug: 123 }], [], 'location'), /Invalid published/);
  assert.throws(() => auditPublishedEditorialKeys([{ kind: 'COUNTRY', slug: 'india' }], [], 'location'), /Invalid published/);
});
