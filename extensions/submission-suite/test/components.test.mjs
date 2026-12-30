import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { importDocuments } from '@pagesignal/submission';
import { ReviewSession } from '@pagesignal/review';
import { mountSubmissionReview } from '@pagesignal/submission-ui';

// The adapters render in their actual framework runtimes, using the same fixture.
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
const keys = ['window', 'document', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'MutationObserver'];
for (const key of keys) globalThis[key] = dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
after(() => {
  dom.window.close();
  for (const key of keys) delete globalThis[key];
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

async function react(host, options) {
  const { createElement, act, StrictMode } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { SubmissionReview } = await import('@pagesignal/submission-react');
  const root = createRoot(host);
  const update = props => act(() => root.render(createElement(StrictMode, null, createElement(SubmissionReview, props))));
  await update(options);
  return { update, destroy: () => act(() => root.unmount()) };
}

async function vue(host, options) {
  const { createApp, h, shallowRef, nextTick } = await import('vue');
  const { SubmissionReview } = await import('@pagesignal/submission-vue');
  const props = shallowRef(options);
  const app = createApp({ render: () => h(SubmissionReview, props.value) });
  app.mount(host);
  return {
    update(next) { props.value = next; return nextTick(); },
    destroy() { app.unmount(); }
  };
}

async function angular(host, options) {
  await import('@angular/compiler');
  const { createComponent } = await import('@angular/core');
  const { createApplication } = await import('@angular/platform-browser');
  const { SubmissionReviewComponent } = await import('@pagesignal/submission-angular');
  const app = await createApplication();
  const ref = createComponent(SubmissionReviewComponent, {
    environmentInjector: app.injector, hostElement: host
  });
  app.attachView(ref.hostView);
  ref.instance.reviewChange.subscribe(options.onChange);
  ref.instance.reviewError.subscribe(options.onError);
  ref.instance.reviewExport.subscribe(options.onExport);
  function update(props) {
    for (const key of ['session', 'reviewer', 'version']) ref.setInput(key, props[key]);
    app.tick();
  }
  update(options);
  return { update, destroy() { ref.destroy(); app.destroy(); } };
}

const docs = await importDocuments([
  new File(['Application\nNamed insured: <em>Harbor</em>\nEffective date: 2027-02-03\nBusiness description: Bakery\nLocation ID: X\nProperty address: 2 Main St'], 'application.txt'),
  new File(['Location ID,Address,TIV\nX,4 Main St,250.05'], 'values.csv')
]);

for (const mount of [mountSubmissionReview, react, vue, angular]) {
  test(mount.name + ' mounts source review, handles decisions, exports and unmounts', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const changes = [], errors = [], exported = [];
    const options = {
      session: new ReviewSession(docs), reviewer: 'AJ',
      onChange: value => changes.push(value), onError: error => errors.push(error),
      onExport: result => exported.push(result)
    };
    const view = await mount(host, options);
    const button = label => [...host.querySelectorAll('button')].find(b => b.textContent === label);
    const note = () => { host.querySelector('textarea').value = 'Address checked'; };
    const discarded = button('Request correction');
    try {
      assert.equal(host.querySelectorAll('.ps-review').length, 1);
      assert.match(host.textContent, /\$250\.05/);
      assert.match(host.textContent, /application\.txt · Page 1/);
      assert.match(host.textContent, /values\.csv · CSV B2/);
      assert.equal(host.querySelector('em'), null);
      assert.ok(button('Mark reviewed').disabled);
      button('Use selected value').click();
      assert.equal(errors.length, 1);
      assert.match(host.querySelector('[role="status"]').textContent, /Select a source/);
      note();
      button('Request correction').click();
      assert.equal(changes.at(-1).pending[0].status, 'requested');
      assert.ok(button('Export JSON').disabled);
      note();
      host.querySelector('input[type=radio]').click();
      button('Use selected value').click();
      assert.equal(changes.at(-1).pending.length, 0);
      assert.ok(button('Export JSON').disabled);
      button('Mark reviewed').click();
      button('Export JSON').click();
      assert.equal(exported[0].total, 25005);
      assert.equal(exported[0].reviewed.reviewer, 'AJ');
      note();
      button('Reopen').click();
      assert.ok(button('Export JSON').disabled);
      assert.equal(changes.at(-1).pending.length, 1);
      assert.equal(changes.length, 4);
      assert.equal(errors.length, 1);
      await view.update({ ...options, session: new ReviewSession(), reviewer: 'BC' });
      assert.doesNotMatch(host.textContent, /Harbor/);
      assert.match(host.textContent, /BC/);
    } finally {
      await view.destroy();
      host.remove();
    }
    assert.equal(host.querySelector('.ps-review'), null);
    discarded.click();
    assert.equal(errors.length, 1);
    assert.equal(changes.length, 4);
  });
}

test('sessions shared across embeds reject decisions against stale evidence', () => {
  const session = new ReviewSession(docs);
  const host = document.createElement('div');
  const errors = [];
  const view = mountSubmissionReview(host, { session, reviewer: 'AD', onError: e => errors.push(e) });
  session.replace(docs, session.snapshot().version);
  host.querySelector('input[type=radio]').click();
  host.querySelector('textarea').value = 'Old source';
  host.querySelector('fieldset button').click();
  assert.equal(errors.length, 1);
  assert.equal(session.snapshot().pending.length, 1);
  assert.equal(host.querySelector('textarea').value, '');
  view.destroy();
});
