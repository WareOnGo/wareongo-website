import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

// Public copy from two reviewed backfill records; no source facts or audit data.
const { tierA, tierB } = JSON.parse(await readFile(new URL('./fixtures/warehouse-copy.json', import.meta.url)));
const { outputFiles } = await build({
  stdin: { contents: `
    import { renderToString } from 'react-dom/server';
    import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom/server';
    import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
    import { HelmetProvider } from 'react-helmet-async';
    import { AuthProvider } from './src/context/AuthContext';
    import WarehouseDetail from './src/pages/WarehouseDetail';
    import { transformWarehouseDetailData } from './src/services/warehouseAPI';
    export { resolveWarehouseCopy, warehouseAboutParagraphs } from './src/lib/warehouseCopy';
    export async function render(copy) {
      const data = { ...transformWarehouseDetailData({
        id: 2208, city: 'Bengaluru', state: 'Karnataka', warehouseType: 'PEB',
        address: 'Hoskote, Bengaluru', photos: [], totalSpaceSqft: [41000, 70000],
        clearHeightFt: '40 ft', numberOfDocks: '18', ratePerSqft: '26',
        fireNocAvailable: true, compliances: '', ldp_copy: copy,
      }), specs: { flooringType: 'VDF' }, related: [] };
      const element = <AuthProvider><QueryClientProvider client={new QueryClient()}>
        <WarehouseDetail />
      </QueryClientProvider></AuthProvider>;
      const handler = createStaticHandler([{ path: '*', loader: () => data, element }]);
      const context = await handler.query(new Request('https://wareongo.com/warehouse/41000-sqft-peb-warehouse-bengaluru-2208'));
      if (context.errors) throw new Error(JSON.stringify(context.errors));
      const helmet = {};
      const html = renderToString(<HelmetProvider context={helmet}><StaticRouterProvider
        router={createStaticRouter(handler.dataRoutes, context)} context={context} /></HelmetProvider>);
      const h = helmet.helmet;
      return '<!doctype html><html><head>' + h.title.toString() + h.meta.toString() + h.script.toString()
        + '</head><body>' + html + '</body></html>';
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
const { resolveWarehouseCopy, warehouseAboutParagraphs, render } = compiled.exports;
const section = (document, id) => document.querySelector(`section[aria-labelledby="${id}"]`);
const normalize = text => text.replace(/\s+/g, ' ').trim();

test('accepts reviewed tier A/B copy and the BTS shorter contract without a fit block', () => {
  assert.deepEqual(resolveWarehouseCopy(tierA), tierA);
  assert.deepEqual(resolveWarehouseCopy(tierB), tierB);
  const bts = { ...tierA, about: tierA.about.split(/\s+/).slice(0, 100).join(' '), fit: null, faqs: tierA.faqs.slice(0, 2) };
  assert.deepEqual(resolveWarehouseCopy(bts), bts);
  assert.equal(warehouseAboutParagraphs(tierA.about).length, 2);
  assert.equal(warehouseAboutParagraphs(tierA.about).join(' '), tierA.about);
});

test('missing, partial and markup-bearing copy selects the template', () => {
  for (const bad of [undefined, null, '', [], {}, JSON.stringify(tierA),
    { ...tierA, about: '' }, { ...tierA, location: 'N/A' },
    { ...tierA, about: '<script>alert(1)</script> ' + tierA.about },
    { ...tierA, meta: '   ' }, { ...tierA, faqs: [] },
    { ...tierA, faqs: [{ q: 'Question?', a: '' }, ...tierA.faqs.slice(1)] },
    { ...tierA, faqs: [tierA.faqs[0], tierA.faqs[0], ...tierA.faqs.slice(2)] },
    { ...tierA, fit: '   ' }, { ...tierA, fit: false },
    { ...tierA, faqs: [{ ...tierA.faqs[0], a: '**Formatted** answer' }, ...tierA.faqs.slice(1)] },
  ]) assert.equal(resolveWarehouseCopy(bad), null);
});

test('concise factual copy renders in SSR with matching FAQs and metadata', async () => {
  const copy = {
    about: 'This PEB warehouse in Bengaluru offers 41,000 sq ft with VDF flooring.',
    location: 'The warehouse is in Hoskote, Bengaluru, Karnataka.',
    fit: 'The listing identifies logistics as a suitable use.',
    faqs: [
      { q: 'What is the offered area?', a: 'The offered area is 41,000 sq ft.' },
      { q: 'What flooring does the warehouse have?', a: 'The warehouse has VDF flooring.' },
    ],
    meta: '41,000 sq ft PEB warehouse in Hoskote, Bengaluru, with VDF flooring.',
  };
  assert.deepEqual(resolveWarehouseCopy(copy), copy);
  const doc = new JSDOM(await render(copy)).window.document;
  const about = section(doc, 'about-this-warehouse-title');
  assert.deepEqual([...about.querySelectorAll('p')].map(el => el.textContent),
    [copy.about, copy.location, copy.fit]);
  assert.deepEqual([...about.querySelectorAll('h3')].map(el => el.textContent),
    ['Location & access', 'Who this suits']);
  assert.equal(doc.querySelector('meta[name="description"]').content, copy.meta);
  assert.deepEqual([...section(doc, 'warehouse-faq-title').querySelectorAll('p')]
    .map(el => el.textContent), copy.faqs.map(f => f.a));
  const schema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(el => JSON.parse(el.textContent)).find(s => s['@type'] === 'FAQPage');
  assert.deepEqual(schema.mainEntity.map(f => ({ q: f.name, a: f.acceptedAnswer.text })), copy.faqs);
});

test('server HTML renders approved H3s, all FAQ answers and matching FAQ schema/meta', async () => {
  const document = new JSDOM(await render(tierA)).window.document;
  const about = section(document, 'about-this-warehouse-title');
  assert.deepEqual([...about.querySelectorAll('h3')].map(el => el.textContent), ['Location & access', 'Who this suits']);
  assert.equal(normalize([...about.querySelector('div').querySelectorAll('p')].map(el => el.textContent).join(' ')), tierA.about);
  assert.equal(about.querySelectorAll('p')[2].textContent, tierA.location);
  assert.equal(about.querySelectorAll('p')[3].textContent, tierA.fit);
  assert.ok(about.classList.contains('max-w-3xl'));
  const specifications = section(document, 'detailed-info-title');
  assert.ok(specifications.compareDocumentPosition(about) & 4, 'description remains after specifications');
  assert.equal(document.querySelector('meta[name="description"]').content, tierA.meta);
  assert.equal(document.querySelector('meta[property="og:description"]').content, tierA.meta);
  const faq = section(document, 'warehouse-faq-title');
  assert.deepEqual([...faq.querySelectorAll('h3')].map(el => el.textContent), tierA.faqs.map(f => f.q));
  assert.deepEqual([...faq.querySelectorAll('p')].map(el => el.textContent), tierA.faqs.map(f => f.a));
  const schema = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .map(el => JSON.parse(el.textContent)).find(s => s['@type'] === 'FAQPage');
  assert.deepEqual(schema.mainEntity.map(f => ({ q: f.name, a: f.acceptedAnswer.text })), tierA.faqs);
});

test('missing and inadequate copy retain the same original description, FAQs and metadata', async () => {
  const baseline = new JSDOM(await render(null)).window.document;
  for (const copy of [undefined, { ...tierA, about: '' }, { ...tierA, faqs: [] }]) {
    const doc = new JSDOM(await render(copy)).window.document;
    for (const id of ['about-this-warehouse-title', 'warehouse-faq-title']) {
      assert.equal(section(doc, id).innerHTML, section(baseline, id).innerHTML);
    }
    assert.equal(doc.querySelector('meta[name="description"]').content, baseline.querySelector('meta[name="description"]').content);
  }
  const about = section(baseline, 'about-this-warehouse-title');
  assert.match(about.textContent, /warehouse is located at/);
  assert.equal(about.querySelectorAll('h3').length, 0);
  assert.ok(about.querySelector('a[href="/request-warehouse"]'));
});

test('optional suitability is omitted and the rest of the listing stays unchanged', async () => {
  const generated = new JSDOM(await render(tierB)).window.document;
  assert.deepEqual([...section(generated, 'about-this-warehouse-title').querySelectorAll('h3')]
    .map(el => el.textContent), ['Location & access']);
  const fallback = new JSDOM(await render(null)).window.document;
  for (const name of ['hero', 'gallery', 'specifications', 'location_map']) {
    const selector = `[data-analytics-section="${name}"]`;
    assert.equal(generated.querySelector(selector)?.innerHTML, fallback.querySelector(selector)?.innerHTML, name);
  }
  assert.equal(generated.querySelector('h1').textContent, fallback.querySelector('h1').textContent);
});
