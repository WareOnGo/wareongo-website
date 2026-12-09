import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

const { outputFiles } = await build({ entryPoints: ['src/hooks/useAdInventoryRefresh.ts'], bundle: true, external: ['react'], write: false, platform: 'node', format: 'cjs' });
const compiled = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const { useAdInventoryRefresh } = compiled.exports;

test('refresh preserves a good snapshot on failure, accepts zero and ignores stale or cancelled reads', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test/bangalore' });
  const oldWindow = globalThis.window, oldDocument = globalThis.document, oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const requests = [];
  const read = signal => new Promise((resolve, reject) => requests.push({ signal, resolve, reject }));
  const View = ({ seed }) => React.createElement('p', null, useAdInventoryRefresh(seed, read));
  const root = createRoot(document.querySelector('#root'));
  const text = () => document.querySelector('p').textContent;
  const warning = console.warn;
  try {
    await act(async () => root.render(React.createElement(View, { seed: 10 })));
    assert.equal(text(), '10');
    console.warn = () => {};
    await act(async () => requests[0].reject(new Error('Temporary inventory outage')));
    assert.equal(text(), '10');
    await act(async () => window.dispatchEvent(new window.Event('focus')));
    await act(async () => window.dispatchEvent(new window.Event('focus')));
    assert.equal(requests[1].signal.aborted, true);
    await act(async () => requests[1].resolve(99));
    assert.equal(text(), '10');
    await act(async () => requests[2].resolve(0));
    assert.equal(text(), '0');
    await act(async () => root.render(React.createElement(View, { seed: 20 })));
    assert.equal(text(), '20');
    await act(async () => root.unmount());
    assert.equal(requests[3].signal.aborted, true);
    window.dispatchEvent(new window.Event('focus'));
    assert.equal(requests.length, 4);
  } finally {
    console.warn = warning; dom.window.close();
    globalThis.window = oldWindow; globalThis.document = oldDocument; globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct;
  }
});
