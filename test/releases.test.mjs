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
 assert.match(syncPanel.querySelector('.hero-version').textContent,/v0\.1\.3/);
 assert.ok(syncPanel.querySelector('a[href="#sync-v0.1.3"]'));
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
  const {packages,version,patches} = metadata.submissionSuite;
  const expected = name => patches?.[name]?.version ?? version;
  assert.equal(new Set(packages).size,10);
  for (const [i,doc] of pages.entries()) {
   const section = doc.getElementById(i===0?'submission-packages':'submission-sdks');
   assert.ok(section);
   assert.match(section.textContent,/placeholder/);
   for (const name of packages) {
    const href = `https://www.npmjs.com/package/@pagesignal/${name}/v/${expected(name)}`;
    assert.equal(section.querySelector(`a[href="${href}"]`)?.textContent,'@pagesignal/'+name);
   }
   const commands = [...section.querySelectorAll('pre code')].map(el=>el.textContent).filter(c=>c.startsWith('npm install '));
   assert.ok(commands.some(command=>command.includes('@pagesignal/submission@')));
   for (const command of commands) {
    for (const token of command.split(/\s+/).filter(t=>t.startsWith('@pagesignal/'))) {
     const [,scopeAndName,tag] = token.split('@');
     const name = scopeAndName.slice('pagesignal/'.length);
     assert.ok(packages.includes(name));
     assert.ok(tag==='preview'||tag===expected(name), token);
    }
   }
  }
  assert.equal(pages[1].querySelector('#submission-sdks pre code').textContent,pages[2].querySelector('#install-submission code').textContent);
 } finally {
  for (const dom of [home,docs,releases]) dom.window.close();
 }
});

test('the four published patches have matching links, pinned instructions and release dates', () => {
 const pages = ['index', 'docs', 'releases'].map(name => new JSDOM(readFileSync('web/'+name+'.html','utf8')));
 try {
  const [home,docs,releases] = pages.map(dom=>dom.window.document);
  const patches = [
   ['sync','0.1.3','sync-v0.1.3','pagesignal-sync'],
   ['orchestrator','0.1.2','orchestrator-v0.1.2','pagesignal-orchestrator'],
   ['healthcare','0.1.1','healthcare-candidate','pagesignal-healthcare'],
   ['submission-api','2.1.0-preview.2','submission-api','submission-sdks']
  ];
  for(const [name,version,id,docsId] of patches) {
   const pkg = '@pagesignal/'+name;
   const href = 'https://www.npmjs.com/package/'+pkg+'/v/'+version;
   const release = releases.getElementById(id).closest('article');
   assert.ok(releases.querySelector('.preview-links a[href="#'+id+'"]'));
   assert.equal(release.querySelector('time').dateTime,'2026-12-31');
   for(const el of [home,docs.getElementById(docsId),release]) {
    assert.ok(el.querySelector('a[href="'+href+'"]'),href);
    if(el!==home) assert.ok([...el.querySelectorAll('pre code')].some(block=>block.textContent.includes(pkg+'@'+version)),pkg);
   }
  }
  const pair = 'npm install --save-exact @pagesignal/submission-api@2.1.0-preview.2 @pagesignal/submission-client@2.1.0-preview.1';
  assert.equal(releases.querySelector('#install-submission-api code').textContent,pair);
  assert.ok([...docs.querySelectorAll('#submission-sdks pre code')].some(block=>block.textContent===pair));
  assert.ok(readFileSync('extensions/submission-suite/README.md','utf8').includes(pair));
  assert.match(releases.querySelector('#platform-review-hardening .tag').textContent,/Source update/);
  assert.equal(releases.querySelector('#platform-review-hardening a').href,'https://github.com/akhi-ninja/page-signal/pull/163');
  assert.ok(releases.getElementById('sync-v0.1.2'));
  assert.ok(releases.getElementById('orchestrator-v0.1.1'));
 } finally {
  for (const dom of pages) dom.window.close();
 }
});

test('preview shortcuts reveal filtered releases and switch to the Sync tab',async () => {
 const dom=new JSDOM(renderReleases(markdown,metadata),{runScripts:'outside-only',url:'https://www.pagesignal.studio/releases'});
 const {window}=dom;
 try {
  const doc=window.document;
  let copied='';
  Object.defineProperty(window.navigator,'clipboard',{value:{writeText:async value=>{copied=value;}}});
  window.eval(readFileSync('web/releases.js','utf8'));
  doc.querySelector('[data-filter=breaking]').click();
  doc.querySelector('.preview-links a[href="#submission-api"]').click();
  assert.equal(doc.getElementById('submission-sdks').hidden,false);
  doc.querySelector('[data-copy=install-submission-api]').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(copied,doc.querySelector('#install-submission-api code').textContent);
  doc.querySelector('.preview-links a[href="#sync-v0.1.3"] span').click();
  assert.equal(doc.getElementById('sync-releases').hidden,false);
  assert.equal(doc.getElementById('pagesignal-releases').hidden,true);
 } finally {window.close();}
});
