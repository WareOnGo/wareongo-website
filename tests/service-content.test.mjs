import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateServicePages, serviceNavigationReady, SERVICE_SLUGS } from '../scripts/lib/service-content.mjs';

const page = () => ({ slug: 'warehouse-search', title: 'Search', seoTitle: 'Search | WareOnGo', description: 'Description',
  summary: 'Introduction', keywords: [], blocks: [{ kind: 'p', text: 'Written service copy' }], faqs: [],
  author: null, thumbnail: null, related: [], datePublished: null, dateModified: null, sortOrder: 0 });

test('an empty approved collection is valid and emits no pages', () => assert.deepEqual(validateServicePages([]), []));
test('blog editorial fields survive generation while private fields are removed', () => {
  const article = { ...page(), author: 'Byline', dateModified: '2026-12-02', related: ['blog'],
    thumbnail: { url: 'https://example.com/warehouse.webp', alt: 'Warehouse', width: 1200, height: 900 } };
  assert.deepEqual(validateServicePages([{ ...article, privateField: 'secret' }]), [article]);
});
test('navigation is hidden until all 23 approved pages have valid written content', () => {
  const all = SERVICE_SLUGS.map(slug => ({ ...page(), slug }));
  assert.equal(SERVICE_SLUGS.length, 23);
  assert.equal(serviceNavigationReady([]), false);
  assert.equal(serviceNavigationReady(all), true);
  for (const slug of SERVICE_SLUGS) {
    assert.equal(serviceNavigationReady(all.filter(p => p.slug !== slug)), false, `Missing ${slug}`);
    assert.equal(serviceNavigationReady(all.map(p => p.slug === slug ? { ...p, blocks: [] } : p)), false, `Blank ${slug}`);
  }
  assert.throws(() => serviceNavigationReady([...all.slice(1), all[1]]), /duplicate/);
});
for (const blocks of [[], [{ kind: 'h2', text: 'Title' }], [{ kind: 'p', text: ' ' }], [{ kind: 'images', images: [], caption: 'Caption' }]]) {
  test(`no public route for unwritten content ${JSON.stringify(blocks)}`, () => assert.deepEqual(validateServicePages([{ ...page(), blocks }]), []));
}
for (const [name, input] of [
  ['bad envelope', {}], ['unknown URL', [{ ...page(), slug: 'manpower-services' }]], ['duplicate', [page(), page()]],
  ['missing metadata', [{ ...page(), seoTitle: '' }]],
  ['bad block', [{ ...page(), blocks: [...page().blocks, { kind: 'html', text: '<script>bad()</script>' }] }]],
  ['broken table', [{ ...page(), blocks: [{ kind: 'table', table: { headers: ['A', 'B'], rows: [['One']] } }] }]],
  ['unsafe image', [{ ...page(), blocks: [...page().blocks, { kind: 'images', images: [{ url: 'javascript:alert(1)', alt: 'Alt', width: 1, height: 1 }] }] }]],
  ['empty FAQ', [{ ...page(), faqs: [{ q: 'Q', a: '' }] }]],
  ['unsafe thumbnail', [{ ...page(), thumbnail: { url: 'javascript:alert(1)', alt: 'Image', width: 20, height: 20 } }]],
  ['bad author', [{ ...page(), author: {} }]],
  ['bad date', [{ ...page(), dateModified: 'yesterday' }]],
  ['bad related articles', [{ ...page(), related: 'not-a-list' }]],
]) test(`${name} stops the build`, () => assert.throws(() => validateServicePages(input)));
