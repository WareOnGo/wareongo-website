import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/lib/sectionViews.ts'], bundle: true, write: false, format: 'esm',
  define: { 'import.meta.env.PROD': 'false', 'import.meta.env.DEV': 'true' } });
const { sectionInView } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const rect = (top, height, left = 0, width = 1000) => ({ top, bottom: top + height, left, right: left + width, width, height });

test('section visibility: half the block, or half the viewport for tall blocks', () => {
  // 400px block, 900px viewport: needs 200px visible.
  assert.equal(sectionInView(rect(701, 400), 1000, 900), false);
  assert.equal(sectionInView(rect(700, 400), 1000, 900), true);
  assert.equal(sectionInView(rect(-200, 400), 1000, 900), true);
  assert.equal(sectionInView(rect(-201, 400), 1000, 900), false);
  // 5000px results grid can never be half visible; filling half the viewport counts.
  assert.equal(sectionInView(rect(450, 5000), 1000, 900), true);
  assert.equal(sectionInView(rect(451, 5000), 1000, 900), false);
  assert.equal(sectionInView(rect(-4550, 5000), 1000, 900), true);
  // Hidden, collapsed or horizontally off-screen blocks never count.
  assert.equal(sectionInView(rect(0, 0), 1000, 900), false);
  assert.equal(sectionInView(rect(0, 400, 1000, 400), 1000, 900), false);
  assert.equal(sectionInView(rect(0, 400), 1000, 0), false);
});

// State machine, in jsdom with a deterministic clock and a scriptable IntersectionObserver.
const { JSDOM } = await import('jsdom');
const tracker = await (async () => {
  // One bundle, so the tracker and recordAnalyticsPage share the analytics module.
  const { outputFiles: [file] } = await build({ stdin: { contents: "export { startSectionViews } from './src/lib/sectionViews.ts'; export { recordAnalyticsPage } from './src/lib/analytics.ts';", resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, write: false, format: 'esm', define: { 'import.meta.env.PROD': 'false', 'import.meta.env.DEV': 'true' } });
  return import('data:text/javascript;base64,' + Buffer.from(file.text).toString('base64'));
})();
const flush = () => new Promise(resolve => setImmediate(resolve));

function page(body, url = 'https://wareongo.com/') {
  const dom = new JSDOM(`<!doctype html><html><head><title>Home</title></head><body>${body}</body></html>`, { url });
  const win = dom.window;
  let now = 0; let nextId = 0; let visibility = 'visible';
  const queue = new Map();
  win.setTimeout = (fn, ms = 0) => { queue.set(++nextId, { at: now + ms, fn }); return nextId; };
  win.clearTimeout = id => queue.delete(id);
  win.requestAnimationFrame = fn => win.setTimeout(fn, 16);
  win.cancelAnimationFrame = id => queue.delete(id);
  win.console.log = () => {};
  win.__WAREONGO_ANALYTICS_TEST__ = true;
  Object.defineProperty(win.document, 'visibilityState', { configurable: true, get: () => visibility });
  const observers = [];
  class FakeIntersectionObserver {
    constructor(callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
    observe(target) { this.targets.add(target); this.callback([{ target, isIntersecting: Boolean(target.__onScreen) }]); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
  }
  Object.assign(globalThis, { window: win, document: win.document, IntersectionObserver: FakeIntersectionObserver,
    MutationObserver: win.MutationObserver, sessionStorage: win.sessionStorage });
  const element = id => win.document.getElementById(id);
  return {
    win, element,
    /** Moves a block to `top` (px from the viewport top) with `height`, then fires the observer and a scroll. */
    place(id, top, height = 400) {
      const node = element(id);
      node.getBoundingClientRect = () => ({ top, bottom: top + height, left: 0, right: 1000, width: height ? 1000 : 0, height });
      node.__onScreen = height > 0 && top < win.innerHeight && top + height > 0;
      for (const observer of observers) if (observer.targets.has(node)) observer.callback([{ target: node, isIntersecting: node.__onScreen }]);
      win.dispatchEvent(new win.Event('scroll'));
    },
    setVisibility(state) { visibility = state; win.document.dispatchEvent(new win.Event('visibilitychange')); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        await flush();
        const due = [...queue].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        queue.delete(due[0]); now = due[1].at; due[1].fn();
      }
      now = end; await flush();
    },
    views: () => (win.dataLayer || []).map(item => Array.from(item)).filter(item => item[0] === 'event' && item[1] === 'section_view').map(item => item[2]),
  };
}
const BODY = `<section id="hero" data-analytics-section="hero"></section><div id="mobile" data-analytics-section="mobile_only"></div>
  <section id="faq" data-analytics-section="faq"></section><div data-analytics-sections="off"><footer id="skeleton" data-analytics-section="footer"></footer></div>
  <div id="bad" data-analytics-section="Bad Id"></div>`;

test('section views need one continuous second, report once per page view, and skip off zones and invalid ids', async () => {
  const p = page(BODY);
  p.place('hero', 0); p.place('mobile', 0, 0); p.place('faq', 2000); p.place('skeleton', 0, 300); p.place('bad', 0, 300);
  tracker.recordAnalyticsPage('Home');
  const stop = tracker.startSectionViews();
  await p.advance(900);
  assert.equal(p.views().length, 0, 'under one second does not count');
  await p.advance(300);
  assert.deepEqual(p.views().map(view => [view.section_id, view.section_position, view.page_path]), [['hero', 1, '/']]);
  // Leaving and returning within the same page view does not repeat it.
  p.place('hero', -1000); await p.advance(100); p.place('hero', 0); await p.advance(2000);
  assert.equal(p.views().length, 1);
  // A block crossed in under a second never counts; a block that stays does.
  p.place('faq', 300); await p.advance(500); p.place('faq', 2000); await p.advance(2000);
  assert.equal(p.views().length, 1);
  p.place('faq', 300); await p.advance(1100);
  assert.deepEqual(p.views().map(view => [view.section_id, view.section_position]), [['hero', 1], ['faq', 2]], 'positions count rendered blocks only');
  assert.ok(!p.views().some(view => ['footer', 'Bad Id', 'mobile_only'].includes(view.section_id)));
  stop();
  p.place('faq', -1000); p.place('mobile', 0, 400); await p.advance(3000);
  assert.equal(p.views().length, 2, 'nothing reports after cleanup');
});

test('a background tab cancels the dwell; it restarts when the tab returns', async () => {
  const p = page(BODY);
  p.place('hero', 0); p.place('mobile', 2000); p.place('faq', 2000); p.place('skeleton', 2000); p.place('bad', 2000);
  tracker.recordAnalyticsPage('Home');
  const stop = tracker.startSectionViews();
  await p.advance(600);
  p.setVisibility('hidden'); await p.advance(3000);
  assert.equal(p.views().length, 0);
  p.setVisibility('visible'); await p.advance(900);
  assert.equal(p.views().length, 0, 'the dwell starts again from zero');
  await p.advance(300);
  assert.equal(p.views().length, 1);
  stop();
});

test('page views: waits for PageHead context, resets on a new sanitized URL without any scroll, ignores stripped params', async () => {
  const p = page(BODY);
  p.place('hero', 0); p.place('mobile', 2000); p.place('faq', 2000); p.place('skeleton', 2000); p.place('bad', 2000);
  tracker.recordAnalyticsPage('Home');
  const stop = tracker.startSectionViews();
  await p.advance(1200);
  assert.equal(p.views().length, 1);
  // The URL changes before PageHead records the new page: never report under the old context.
  p.win.history.pushState({}, '', '/about-us');
  p.place('hero', 0); await p.advance(3000);
  assert.equal(p.views().length, 1);
  // PageHead records it; identical DOM, no scroll and no title mutation still start a new page view.
  tracker.recordAnalyticsPage('About WareOnGo', false);
  await p.advance(1200);
  assert.deepEqual(p.views().map(view => [view.section_id, view.page_path, view.page_title]),
    [['hero', '/', 'Home'], ['hero', '/about-us', 'About WareOnGo']]);
  // Params the analytics URL drops (listing page=N) are the same page view.
  p.win.history.replaceState({}, '', '/about-us?page=3');
  tracker.recordAnalyticsPage('About WareOnGo');
  p.place('hero', -1000); await p.advance(100); p.place('hero', 0); await p.advance(2000);
  assert.equal(p.views().length, 2);
  stop();
});
