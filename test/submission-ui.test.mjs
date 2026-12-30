import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

test('sample review, signoff, replacement by uploaded documents, file removal and clearing', async t => {
  const html = readFileSync(new URL('../web/insurance/submission.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  const { document } = window;
  const get = id => document.getElementById(id);
  const click = query => document.querySelector(query).click();
  globalThis.document = document;
  globalThis.confirm = () => true;
  t.after(() => { delete globalThis.document; delete globalThis.confirm; window.close(); });
  await import('../web/insurance/submission/app.mjs');
  assert.equal(get('pending').textContent, '2');
  assert.ok(get('sign').disabled && get('export').disabled);
  get('reviewer').value = 'Review team';
  for (let i = 0; i < 2; i++) {
    click('#inspector input[type=radio]');
    get('reason').value = 'Checked original';
    click('#inspector .primary');
  }
  assert.equal(get('pending').textContent, '0');
  assert.ok(!get('sign').disabled && get('export').disabled);
  get('sign').click();
  assert.equal(get('export').disabled, false);
  const files = [
    new File(['Application\nNamed insured: <em>Example</em>\nEffective date: 2027-01-01\nBusiness description: Bakery'], 'app.txt'),
    new File(['Address,TIV\n1 Main St,10.10'], 'sov.csv')
  ];
  const event = new window.Event('drop', { cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files } });
  get('drop').dispatchEvent(event);
  assert.equal(get('workspace').disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('workspace').disabled, false);
  assert.equal(get('insured').textContent, '<em>Example</em>');
  assert.equal(get('insured').children.length, 0);
  assert.equal(get('total').textContent, '$10.10');
  assert.equal(get('mode').textContent, '');
  assert.equal(get('reviewer').value, '');
  assert.equal(get('export').disabled, true);
  assert.doesNotMatch(get('history').textContent, /Supplement/);
  click('[data-panel="schedule"]');
  assert.match(get('schedule').textContent, /sov.csv · CSV B2/);
  click('[data-panel="docs"]');
  click('.file button:last-child');
  assert.equal(get('file-count').textContent, '1');
  assert.ok(get('sign').disabled);
  get('reset').click();
  assert.ok(get('workspace').hidden);
  assert.equal(get('docs').textContent, '');
});
