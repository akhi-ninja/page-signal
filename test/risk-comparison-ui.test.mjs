import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

test('comparison screen supports evidence selection, edits, reset and current JSON export', async t => {
  const html = readFileSync(new URL('../web/insurance/risk-intelligence.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const { document } = window;
  const get = id => document.getElementById(id);
  const original = globalThis.document;
  globalThis.document = document;
  t.after(() => {
    window.close();
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  await import('../web/insurance/risk-intelligence.mjs');
  assert.match(get('status').textContent, /3 activities/);
  assert.match(get('neighbors-b').textContent, /Bakery delivery route/);
  const second = get('case-b');
  document.querySelector('#matrix .row:last-child .b button').click();
  assert.equal(second.value.slice(second.selectionStart, second.selectionEnd), 'company-owned vans');
  const choice = get('scenario');
  for (const value of ['seafood', 'photography', 'uncertain', 'roofing']) {
    choice.value = value;
    choice.dispatchEvent(new window.Event('change'));
    assert.equal(get('matrix').hidden, false);
  }
  assert.match(get('matrix').textContent, /Subcontracted work/);
  const edit = (el, text) => {
    el.value = text;
    el.dispatchEvent(new window.Event('input'));
  };
  edit(second, 'No deliveries or trucks. <img src=x>');
  assert.match(get('matrix').textContent, /Verify wording/);
  assert.equal(get('matrix').querySelector('img'), null);
  assert.equal(choice.value, 'custom');
  let file;
  t.mock.method(URL, 'createObjectURL', blob => { file = blob; return 'blob:test'; });
  t.mock.method(window.HTMLAnchorElement.prototype, 'click', () => {});
  get('export').click();
  const data = JSON.parse(await file.text());
  assert.equal(data.businesses[1].description, second.value);
  assert.deepEqual(data.businesses[1].review.activities, []);
  edit(second, '');
  edit(get('case-a'), '');
  assert.equal(get('export').disabled, true);
  assert.equal(get('matrix').hidden, true);
  get('reset').click();
  assert.equal(choice.value, 'roofing');
  assert.match(get('result-a').textContent, /238160/);
  assert.equal(get('export').disabled, false);
});

test('enterprise validation and acknowledgement still work with pre-panel HTML', async t => {
  const html = readFileSync(new URL('../web/insurance/enterprise.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const { document } = window;
  const get = id => document.getElementById(id);
  get('risk-review').remove();
  const previousWindow = globalThis.window;
  globalThis.window = window;
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const original = globalThis.document;
  globalThis.document = document;
  t.after(() => {
    window.close();
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  await import('../web/insurance/enterprise.mjs');
  await get('run').onclick();
  assert.equal(get('status').textContent, 'awaiting review');
  assert.equal(get('export').disabled, true);
  get('ack').checked = true;
  await get('ack').onchange();
  assert.equal(get('status').textContent, 'preview ready');
  assert.equal(get('export').disabled, false);
  get('scenario').value = 'conflict';
  await get('run').onclick();
  assert.equal(get('status').textContent, 'blocked');
  assert.equal(get('export').disabled, true);
});
