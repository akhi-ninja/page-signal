import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {parseChangelog,renderReleases} from '../scripts/build-releases.mjs';
const markdown=readFileSync('CHANGELOG.md','utf8'),metadata=JSON.parse(readFileSync('docs/releases.json','utf8'));
test('release history includes real published versions and distinguishes npm-only history',()=>{
 const html=renderReleases(markdown,metadata),dom=new JSDOM(html);const document=dom.window.document;
 assert.deepEqual(parseChangelog(markdown).map(r=>r.version),['2.0.0','1.1.1','0.1.0']);
 assert.equal(document.querySelectorAll('.history > article.release').length,parseChangelog(markdown).length + (metadata.submissionSuite ? 1 : 0) + metadata.orchestrator.length + (metadata.platformUpdates??[]).length + (metadata.candidates??[]).length);
 assert.ok(document.getElementById('orchestrator-v0.1.1'));
 const sync=document.getElementById('sync-v0.1.0');
 assert.equal(sync.closest('.product-releases').id,'sync-releases');
 assert.ok(sync.querySelector('a[href="https://www.npmjs.com/package/@pagesignal/sync/v/0.1.0"]'));
 assert.equal(document.querySelectorAll('#v0\\.1\\.0 a[href*="releases/tag"]').length,0);
 assert.match(document.querySelector('#react-migration').textContent,/src/);
 assert.match(document.querySelector('#react-migration').textContent,/adapter.extract/);
 assert.ok(!html.includes('0.0.0-stage'));
 assert.equal(document.querySelector('link[rel=canonical]').href,'https://www.pagesignal.studio/releases');
 assert.deepEqual(JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).hasPart.map(x=>x.name),['PageSignal 2.0.0','PageSignal 1.1.1','PageSignal 0.1.0']);
 dom.window.close();
});
test('release filters, migration links, keyboard tabs and copy work together',async()=>{
 const dom=new JSDOM(renderReleases(markdown,metadata),{runScripts:'outside-only',url:'https://www.pagesignal.studio/releases'});const {window}=dom;let copied='';
 Object.defineProperty(window.navigator,'clipboard',{value:{writeText:async text=>{copied=text;}}});
 window.eval(readFileSync('web/releases.js','utf8'));
 window.document.querySelector('[data-filter=breaking]').click();assert.equal([...window.document.querySelectorAll('.history > .release')].filter(x=>!x.hidden).length,1);
 const syncTab=window.document.getElementById('product-tab-sync');
 const mainTab=window.document.getElementById('product-tab-pagesignal');
 const syncPanel=window.document.getElementById('sync-releases');
 assert.equal(syncPanel.hidden,true);
 mainTab.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 assert.equal(window.document.activeElement,syncTab);
 assert.equal(window.location.hash,'#sync-releases');
 assert.equal(syncPanel.hidden,false);
 assert.match(syncPanel.querySelector('.hero-version').textContent,/v0\.1\.2/);
 assert.ok(syncPanel.querySelector('a[href="#sync-v0.1.2"]'));
 assert.equal(window.document.getElementById('pagesignal-releases').hidden,true);
 assert.equal(window.document.getElementById('sync-v0.1.0').hidden,false);
 window.history.replaceState(null,'','#sync-v0.1.0');
 window.dispatchEvent(new window.HashChangeEvent('hashchange'));
 assert.equal(syncTab.getAttribute('aria-selected'),'true');
 syncTab.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 const buildTab=window.document.getElementById('product-tab-buildtrial');
 assert.equal(window.document.activeElement,buildTab);
 window.history.replaceState(null,'','#buildtrial-v0.1.0');
 window.dispatchEvent(new window.HashChangeEvent('hashchange'));
 assert.equal(buildTab.getAttribute('aria-selected'),'true');
 assert.equal(window.document.getElementById('buildtrial-releases').hidden,false);
 mainTab.click();
 assert.equal(syncPanel.hidden,true);
 window.document.querySelector('a[href="#v0.1.0"]').click();assert.equal([...window.document.querySelectorAll('.history > .release')].filter(x=>!x.hidden).length,parseChangelog(markdown).length + (metadata.submissionSuite ? 1 : 0) + metadata.orchestrator.length + (metadata.platformUpdates??[]).length + (metadata.candidates??[]).length);
 const tab=window.document.getElementById('tab-react');tab.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 assert.equal(window.document.activeElement.id,'tab-angular');assert.equal(window.document.getElementById('install-angular').hidden,false);assert.equal(window.document.getElementById('install-react').hidden,true);
 window.document.querySelector('[data-copy=install-angular]').click();await new Promise(resolve=>setImmediate(resolve));assert.equal(copied,'npm install @pagesignal/angular@2.0.0');
 dom.window.close();
});
test('new changelog versions appear without inventing dates and note text is escaped',()=>{
 const html=renderReleases('## 2.0.1\n\n- <script>example</script>\n\n'+markdown,metadata);
 assert.match(html,/id="v2.0.1"/);assert.match(html,/&lt;script&gt;example&lt;\/script&gt;/);assert.ok(!html.includes('<script>example'));
 assert.throws(()=>parseChangelog('## invalid\n- bad'),/stable version/);
});

test('candidate cards do not advertise unpublished npm packages',()=>{
 const dom=new JSDOM(renderReleases(markdown,metadata));
 for(const candidate of metadata.candidates??[]){
  const card=dom.window.document.getElementById(candidate.name+'-candidate');
  assert.ok(card);
  if(candidate.published===true){assert.match(card.textContent,/Published on npm/);assert.ok(card.querySelector('a[href*="npmjs.com/package/@pagesignal/'+candidate.name+'"]'));}else{assert.equal(card.querySelectorAll('a[href*="npmjs.com"]').length,0);assert.ok(card.textContent.includes(candidate.status??'npm pending'));}
  assert.ok(card.querySelector('a[href="/docs#pagesignal-'+candidate.name+'"]'));
 }
 for(const update of metadata.platformUpdates??[]) assert.ok(dom.window.document.getElementById('platform-'+update.id));
 dom.window.close();
});

test('the public package directory, docs and releases agree on npm availability', () => {
 const home = new JSDOM(readFileSync('web/index.html','utf8'));
 const docs = new JSDOM(readFileSync('web/docs.html','utf8'));
 const releases = new JSDOM(renderReleases(markdown,metadata));
 try {
  const pages = [home,docs,releases].map(dom => dom.window.document);
  for (const doc of pages) {
   assert.doesNotMatch(doc.body.textContent,/npm (?:publication is )?pending|npm status unverified|registry publication is not verified|unpublished @pagesignal\/orchestrator/i);
   assert.equal(doc.querySelector('a[href*="npmjs.com/package/@pagesignal/enterprise"]'),null);
   for (const name of ['agents','connectors','insurance','healthcare','retail']) {
    assert.ok(doc.querySelector(`a[href^="https://www.npmjs.com/package/@pagesignal/${name}"]`),name);
   }
  }
  for (const name of metadata['2.0.0'].packages) {
   assert.ok(pages[0].querySelector(`#packages a[href="https://www.npmjs.com/package/@pagesignal/${name}"]`));
  }
  const {packages,version} = metadata.submissionSuite;
  assert.equal(new Set(packages).size,10);
  for (const [i,doc] of pages.entries()) {
   const section = doc.getElementById(i===0?'submission-packages':'submission-sdks');
   assert.ok(section);
   assert.match(section.textContent,/placeholder/);
   for (const name of packages) {
    const href = `https://www.npmjs.com/package/@pagesignal/${name}/v/${version}`;
    assert.equal(section.querySelector(`a[href="${href}"]`)?.textContent,'@pagesignal/'+name);
   }
   const command = section.querySelector('pre code').textContent;
   assert.ok(command.includes('@pagesignal/submission@'));
   for (const token of command.split(/\s+/).filter(t=>t.startsWith('@pagesignal/'))) {
    const [,name,tag] = token.split('@');
    assert.ok(packages.includes(name.slice('pagesignal/'.length)));
    assert.ok(tag==='preview'||tag===version, token);
   }
  }
  assert.equal(pages[1].querySelector('#submission-sdks pre code').textContent,pages[2].querySelector('#install-submission code').textContent);
 } finally {
  for (const dom of [home,docs,releases]) dom.window.close();
 }
});
