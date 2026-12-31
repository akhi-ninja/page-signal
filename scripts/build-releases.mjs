import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inline = value => escape(value).replace(/`([^`]+)`/g,'<code>$1</code>');
export function parseChangelog(markdown) {
 return markdown.split(/^## /m).slice(1).map(block=>{const [version,...lines]=block.trim().split('\n');if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Use a stable version heading: '+version);return {version,lines};});
}
function notes(lines){let html='',list=false;const close=()=>{if(list){html+='</ul>';list=false;}};for(const line of lines){if(line.startsWith('- ')){if(!list){html+='<ul>';list=true;}html+='<li>'+inline(line.slice(2))+'</li>';}else{close();if(line.startsWith('### '))html+='<h4>'+inline(line.slice(4))+'</h4>';else if(line.trim())html+='<p>'+inline(line)+'</p>';}}close();return html;}
export function renderReleases(markdown,metadata){
 const releases=parseChangelog(markdown);if(new Set(releases.map(r=>r.version)).size!==releases.length)throw new Error('Duplicate release version');
 const latest=releases[0].version;
 const packageVersion=name=>releases.find(r=>metadata[r.version]?.packages?.includes(name))?.version??latest;
 const link=(name,version)=>`https://www.npmjs.com/package/@pagesignal/${name}/v/${version}`;
 const migration=`<section class="migration" id="react-migration" aria-labelledby="migration-title"><div class="notice-head"><span class="notice-icon" aria-hidden="true">!</span><div><span class="overline">Breaking change · React</span><h3 id="migration-title">Upgrading from the iframe wrapper?</h3></div></div><p>React v2 renders native components. Replace the old <code>src</code>, <code>title</code> and <code>height</code> props with an extraction adapter.</p><div class="comparison"><div><span class="code-label">Before · React v1</span><pre><code>&lt;PageSignalWorkspace
  src="/pagesignal/"
  title="Document extraction"
  height="850px"
/&gt;</code></pre></div><div><span class="code-label">After · React v2</span><pre><code>import { adapter } from './document-adapter';

&lt;PageSignalWorkspace
  adapter={adapter}
  maxFiles={10}
  concurrency={2}
/&gt;</code></pre></div></div><ol><li>Upgrade <code>@pagesignal/react</code> to <code>2.0.0</code>.</li><li>Provide <code>adapter.extract({file, signal})</code> and, for questions, <code>adapter.query(...)</code>.</li><li>Keep authentication, provider credentials, OCR and PDF rendering in your application’s backend or processing adapter.</li></ol><p class="note">This migration applies to the React npm integration. The hosted PageSignal workspace does not require changes from its users.</p><a class="text-link" href="/docs#native-workspace-integration">Read the integration and migration guide</a></section>`;
 const cards=releases.map(({version,lines},index)=>{
  const meta=metadata[version]||{title:'PageSignal '+version,summary:'Release notes and updates.',packages:[],kind:'update'};
  if(meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date))throw new Error('Invalid release date');
  const date=meta.date?new Date(meta.date+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}):'Release notes';
  const packageLinks=meta.packages.map(name=>`<a href="${link(name,version)}">@pagesignal/${escape(name)}</a>`).join('');
  return `<article class="release ${index===0?'featured':''}" id="v${version}" data-breaking="${!!meta.breaking}" aria-labelledby="title-${version}"><div class="release-date">${meta.date?`<time datetime="${meta.date}">${date}</time>`:date}<span>v${version}</span></div><div class="release-card"><div class="release-top"><span class="version">v${version}</span>${index===0?'<span class="tag latest">Latest release</span>':''}${meta.breaking?'<span class="tag breaking">Breaking change</span>':`<span class="tag">${meta.kind==='initial'?'Initial npm release':'Improvements'}</span>`}<a class="permalink" href="#v${version}" aria-label="Link to version ${version}">#</a></div><h2 id="title-${version}">${escape(meta.title)}</h2><p class="summary">${escape(meta.summary)}</p>${index===0?'<div class="frameworks"><span><b class="framework angular">A</b>Angular 21</span><span><b class="framework vue">V</b>Vue 3.5</span><span><b class="framework react">R</b>React 18 / 19</span></div>':''}${meta.breaking&&version==='2.0.0'?migration:''}<${index===0?'section':'details'} class="release-notes">${index===0?'<h3>What changed</h3>':'<summary>Read the full release notes</summary>'}${notes(lines)}</${index===0?'section':'details'}><div class="package-links" aria-label="Packages in version ${version}">${packageLinks}</div><div class="release-links">${meta.github?`<a href="https://github.com/akhi-ninja/page-signal/releases/tag/v${version}">View GitHub release</a>`:meta.packages.length?'<span class="note">Published on npm · No GitHub release tag</span>':'<span class="note">Hosted platform update · No npm version change</span>'}<a href="/docs">Documentation</a></div></div></article>`;
 }).join('');
 const versionDate = date => date
   ? `<time datetime="${escape(date)}">${escape(new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}))}</time>`
   : '';
 const install = (id, label, command) => `<div class="install-panel" id="install-${escape(id)}">
   <span class="code-label">npm</span><pre><code>${escape(command)}</code></pre>
   <button class="copy" type="button" data-copy="install-${escape(id)}" aria-label="Copy ${escape(label)} install command" hidden>Copy command</button>
 </div>`;
 const changes = items => notes(items.map(item=>'- '+item));
 const orchestratorCards=(metadata.orchestrator??[]).map(({version,date,title,summary,notes:items})=>`
  <article class="release" id="orchestrator-v${escape(version)}">
   <div class="release-date">${versionDate(date)}<span>v${escape(version)}</span></div>
   <div class="release-card">
    <div class="release-top"><span class="version">v${escape(version)}</span><span class="tag">Orchestrator · Developer preview</span></div>
    <h2>${escape(title)}</h2><p class="summary">${escape(summary)}</p>
    <div class="release-notes">${changes(items)}</div>
    ${install('orchestrator-'+version,'Orchestrator '+version,'npm install @pagesignal/orchestrator@'+version)}
    <div class="package-links"><a href="${escape(link('orchestrator',version))}">@pagesignal/orchestrator</a></div>
    <div class="release-links"><a href="/docs#pagesignal-orchestrator">Integration and migration guidance</a></div>
   </div>
  </article>`).join('');
 const suite=metadata.submissionSuite;
 // The server can ship a patch without changing its client, SDKs or UI adapters.
 const suiteVersion=name=>suite.patches?.[name]?.version??suite.version;
 const suiteInstall=(...names)=>'npm install --save-exact '+names.map(name=>'@pagesignal/'+name+'@'+suiteVersion(name)).join(' ');
 const api=suite?.patches?.['submission-api'];
 const suiteCard=suite?`<article class="release" id="submission-sdks">
  <div class="release-date">${versionDate(api?.date??suite.date)}<span>Submission SDKs</span></div>
  <div class="release-card">
   <span class="tag">Published on npm · Developer preview</span>
   <h2>${escape(suite.title)}</h2>
   <p class="summary">${escape(suite.summary)}</p>
   ${api?`<section id="submission-api" class="release-notes">
     <h3>REST API ${escape(api.version)}</h3>
     ${changes(api.notes)}
     <p>Pair the server with client ${escape(suiteVersion('submission-client'))}. Upgrading the server requires no change to the other nine packages.</p>
     ${install('submission-api','submission server and client',suiteInstall('submission-api','submission-client'))}
   </section>`:''}
   <h3>Submission libraries ${escape(suite.version)}</h3>
   <p>Use Node.js 24.14+ and fictional documents. Specify the preview version for each package to avoid installing a placeholder. The stable workspace packages remain at v${escape(latest)}.</p>
   ${install('submission','submission',suiteInstall('submission','review'))}
   <div class="package-links" aria-label="Submission packages">${suite.packages.map(name=>`<a href="${escape(link(name,suiteVersion(name)))}" title="v${escape(suiteVersion(name))}">@pagesignal/${escape(name)}</a>`).join('')}</div>
   <div class="release-links"><a href="/docs#submission-sdks">Installation and examples</a><a href="https://pagesignal-submissions.vercel.app/openapi.json">OpenAPI contract</a><a href="/insurance/submission.html">Try a sample submission</a></div>
  </div>
 </article>`:'';
 const platformCards=(metadata.platformUpdates??[]).map(u=>`<article class="release" id="platform-${escape(u.id)}">
   <div class="release-date">${versionDate(u.date)}</div>
   <div class="release-card">
    <span class="tag">${escape(u.status??'Hosted platform update')}</span><h2>${escape(u.title)}</h2>
    <p>${escape(u.summary)}</p><div class="release-notes">${changes(u.notes)}</div>
    ${u.pullRequest?`<a href="https://github.com/akhi-ninja/page-signal/pull/${escape(u.pullRequest)}">View changes in PR #${escape(u.pullRequest)}</a>`:'<a href="/agent-studio">Agent Studio</a>'}
   </div>
 </article>`).join('');
 const candidateCards=(metadata.candidates??[]).map(c=>`<article class="release" id="${escape(c.name)}-candidate">
  <div class="release-date">${versionDate(c.date)}<span>v${escape(c.version)}</span></div>
  <div class="release-card">
   <span class="tag">${escape(c.status??"Release candidate · npm pending")}</span>
   <h2>${escape(c.title)}</h2><p>${escape(c.summary)}</p>
   ${c.notes?`<div class="release-notes">${changes(c.notes)}</div>`:''}
   ${c.published?install(c.name,c.name,'npm install @pagesignal/'+c.name+'@'+c.version):''}
   <a href="/docs#pagesignal-${escape(c.name)}">Documentation</a>
   ${c.published===true&&c.npm?` · <a href="${escape(link(c.name,c.version))}">npm package</a>`:""}
   ${c.npm?` · <a href="https://github.com/akhi-ninja/page-signal/tree/main/extensions/${escape(c.name)}">Source</a>`:""}
  </div>
 </article>`).join('').replace(/^ +$/gm,'');
 const syncReleases=metadata.sync??[];
 const syncCards=syncReleases.map(({version,date,title,summary,notes:changes})=>{
  if(!/^\d+\.\d+\.\d+$/.test(version)||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Invalid Sync release version or date');
  const formatted=new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
  return `<article class="release" id="sync-v${version}" aria-labelledby="sync-title-${version}"><div class="release-date"><time datetime="${date}">${formatted}</time><span>v${version}</span></div><div class="release-card"><div class="release-top"><span class="version">v${version}</span><span class="tag">Developer preview</span><a class="permalink" href="#sync-v${version}" aria-label="Link to Sync version ${version}">#</a></div><h3 class="sync-release-title" id="sync-title-${version}">${escape(title)}</h3><p class="summary">${escape(summary)}</p><div class="release-notes"><h4>What changed</h4>${notes(changes.map(change=>'- '+change))}</div><div class="install-panel" id="install-sync-${version}"><span class="code-label">npm</span><pre><code>npm install @pagesignal/sync@${version}</code></pre><button class="copy" type="button" data-copy="install-sync-${version}" aria-label="Copy Sync install command" hidden>Copy command</button></div><div class="package-links" aria-label="Sync package"><a href="${link('sync',version)}">@pagesignal/sync</a></div><div class="release-links"><a href="/sync">PageSignal Sync</a><a href="/docs#pagesignal-sync">Documentation</a></div></div></article>`;
 }).join('');
 const syncLatest=syncReleases[0]?.version;
 const orchestrator=metadata.orchestrator?.[0];
 const healthcare=metadata.candidates?.find(c=>c.name==='healthcare'&&c.published);
 const quickLinks=[
   api&&['Submission API',api.version,'submission-api'],
   syncLatest&&['Sync',syncLatest,'sync-v'+syncLatest],
   orchestrator&&['Orchestrator',orchestrator.version,'orchestrator-v'+orchestrator.version],
   healthcare&&['Healthcare',healthcare.version,'healthcare-candidate']
 ].filter(Boolean);
 const previewLinks=quickLinks.length?`<nav class="preview-links" aria-label="Recent npm previews">
   <span class="overline">Latest previews</span>
   ${quickLinks.map(([label,version,id])=>`<a href="#${escape(id)}">${escape(label)} <span>${escape(version)}</span></a>`).join('')}
 </nav>`:'';
 const productNav=syncLatest?`<nav class="product-tabs" aria-label="Product releases"><a id="product-tab-pagesignal" href="#pagesignal-releases">PageSignal</a><a id="product-tab-sync" href="#sync-releases">PageSignal Sync</a><a id="product-tab-buildtrial" href="#buildtrial-releases">BuildTrial</a></nav>`:'';
 const buildTrialCards = metadata.buildtrial.map(buildTrial => `<article class="release" id="buildtrial-v${escape(buildTrial.version)}"><div class="release-date"><a href="https://www.npmjs.com/package/buildtrial/v/${escape(buildTrial.version)}">npm release</a></div><div class="release-card"><span class="version">v${escape(buildTrial.version)}</span><h2>${escape(buildTrial.title)}</h2><p>${escape(buildTrial.summary)}</p><a href="/buildtrial">Explore BuildTrial</a> · <a href="/docs#buildtrial">Read the documentation</a></div></article>`).join('');
 const buildTrialSection = `<div class="product-releases" id="buildtrial-releases"><section class="hero"><div><span class="eyebrow">BuildTrial releases</span><h1>What’s new in <span>BuildTrial.</span></h1><p>Webpack build comparisons for JavaScript apps and TypeScript libraries.</p></div></section>${buildTrialCards}</div>`;
 const syncSection=syncLatest?`<div class="product-releases" id="sync-releases"><section class="hero"><div><span class="eyebrow"><span aria-hidden="true"></span>THE PAGESIGNAL SYNC CHANGELOG</span><h1>What’s new<br>in <span>PageSignal Sync.</span></h1><p>Release notes for the standalone offline-first TypeScript SDK.</p></div><div class="release-highlight"><span class="overline">NOW AVAILABLE</span><div class="hero-version">v${syncLatest}<span class="tag">Developer preview</span></div><p>Offline edits and self-hosted sync for React, Angular and Vue.</p><a href="#sync-v${syncLatest}">Explore the latest release</a></div></section><div class="page-layout"><div><div class="history-toolbar"><h2>Sync release history <span>${syncReleases.length}</span></h2></div>${syncCards}</div><aside class="sidebar" aria-label="Sync release resources"><div class="sidebar-card"><span class="overline">ON THIS PAGE</span><nav aria-label="Sync release versions">${syncReleases.map(({version})=>`<a href="#sync-v${version}"><span>v${version}</span><small>Preview</small></a>`).join('')}</nav><a class="migration-link" href="/docs#pagesignal-sync">Sync documentation</a></div></aside></div></div>`:'';
 const schema={'@context':'https://schema.org','@type':'CollectionPage',name:'PageSignal release notes',url:'https://www.pagesignal.studio/releases',description:'PageSignal release history, package updates and migration guidance.',hasPart:releases.map(r=>({'@type':'CreativeWork',name:'PageSignal '+r.version,url:'https://www.pagesignal.studio/releases#v'+r.version,...(metadata[r.version]?.date?{datePublished:metadata[r.version].date}:{})}))};
 return `<!doctype html>
<!-- Generated from CHANGELOG.md and docs/releases.json. Run npm run releases:build. -->
<html lang="en"><head>
<!-- Google Tag Manager -->
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-MKHN9RHR"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<!-- End Google Tag Manager -->
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>What’s New | PageSignal Releases &amp; Upgrade Guides</title>
<meta name="description" content="Explore PageSignal enterprise framework previews, industry modules, SDK release history, migration guides and developer tools.">
<meta name="keywords" content="PageSignal releases, SDK changelog, BuildTrial release notes">
<meta property="og:type" content="website">
<meta property="og:url" content="https://www.pagesignal.studio/releases">
<meta property="og:site_name" content="PageSignal">
<meta property="og:title" content="What’s New | PageSignal Releases &amp; Upgrade Guides">
<meta property="og:description" content="Explore PageSignal enterprise framework previews, industry modules, SDK release history, migration guides and developer tools.">
<meta property="og:image" content="https://www.pagesignal.studio/social/home.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="PageSignal — Open-source developer tools">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://www.pagesignal.studio/social/home.png">
<meta name="twitter:image:alt" content="PageSignal — Open-source developer tools">
<meta name="twitter:title" content="What’s New | PageSignal Releases &amp; Upgrade Guides">
<meta name="twitter:description" content="Explore PageSignal enterprise framework previews, industry modules, SDK release history, migration guides and developer tools.">
<link rel="canonical" href="https://www.pagesignal.studio/releases"><meta name="theme-color" content="#10122d"><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/releases.css"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script><script src="/releases.js" defer></script></head><body><a class="skip" href="#main">Skip to release notes</a><header><a class="brand" href="/"><img src="/pagesignal-icon-84.webp" width="42" height="42" alt="">PageSignal</a><nav aria-label="Main navigation"><a href="/docs">Documentation</a><a href="/releases" aria-current="page">What’s New</a><a class="workspace-link" href="/extractor">Open workspace</a></nav></header><main id="main">${productNav}<div class="product-releases" id="pagesignal-releases"><section class="hero"><div><span class="eyebrow"><span aria-hidden="true"></span>THE PAGESIGNAL CHANGELOG</span><h1>What’s new<br>in <span>PageSignal.</span></h1><p>Find the latest npm packages, see what changed and choose the right version for your application.</p></div><div class="release-highlight"><span class="overline">WORKSPACE PACKAGES</span><div class="hero-version">v${latest}<span class="tag latest">Stable</span></div><p>${escape(metadata[latest]?.summary??'Native Angular, Vue and React.')}</p><a href="#v${latest}">Explore the stable release</a></div></section>${previewLinks}<div class="page-layout"><div class="history"><div class="history-toolbar"><h2>Release history <span>${releases.length+(suite?1:0)+(metadata.orchestrator??[]).length+(metadata.platformUpdates??[]).length+(metadata.candidates??[]).length}</span></h2><div class="filters" role="group" aria-label="Filter releases" hidden><button type="button" data-filter="all" aria-pressed="true">All updates</button><button type="button" data-filter="breaking" aria-pressed="false">Breaking changes</button></div></div><p class="sr-only" id="filter-status" role="status" aria-live="polite"></p>${suiteCard}${platformCards}${candidateCards}${orchestratorCards}${cards}</div><aside class="sidebar" aria-label="Release resources"><div class="sidebar-card"><span class="overline">ON THIS PAGE</span><nav aria-label="Release versions">${releases.map((r,i)=>`<a href="#v${r.version}"><span>v${r.version}</span><small>${i===0?'Latest':metadata[r.version]?.kind==='initial'?'First release':'Improvements'}</small></a>`).join('')}</nav><a class="migration-link" href="#react-migration">React v2 migration guide</a></div><div class="sidebar-card install-card"><span class="overline">BUILD WITH PAGESIGNAL</span><h3>Your framework.<br>Your application.</h3><p>Install a native workspace and connect your extraction backend.</p><div class="install-tabs" role="tablist" aria-label="Framework installation" hidden>${['React','Angular','Vue'].map((name,i)=>`<button type="button" role="tab" id="tab-${name.toLowerCase()}" aria-controls="install-${name.toLowerCase()}" aria-selected="${i===0}" tabindex="${i===0?'0':'-1'}">${name}</button>`).join('')}</div>${['react','angular','vue'].map(name=>`<div class="install-panel" id="install-${name}" role="tabpanel" aria-labelledby="tab-${name}"><span class="code-label">${name[0].toUpperCase()+name.slice(1)}</span><pre><code>npm install @pagesignal/${name}@${packageVersion(name)}${name==='react'?' react react-dom':name==='vue'?' vue':''}</code></pre><button class="copy" type="button" data-copy="install-${name}" aria-label="Copy ${name} install command" hidden>Copy command</button></div>`).join('')}<a href="/docs#native-workspace-integration">Integration documentation</a><p class="note">Native components use your adapter. Keep provider keys on the server.</p><span class="sr-only" id="copy-status" role="status" aria-live="polite"></span></div><div class="sidebar-note"><h3>Built in the open.</h3><p>Explore the source, report a bug or suggest what should come next.</p><a href="https://github.com/akhi-ninja/page-signal">PageSignal on GitHub</a></div></aside></div><section class="closing"><div><span class="overline">FROM PAPER TO POSSIBILITY</span><h2>Put the latest improvements to work.</h2><p>Explore enterprise workflows, industry modules and document intelligence.</p></div><a class="primary" href="/extractor">Open the workspace</a></section></div>${syncSection}${buildTrialSection}</main><footer><a class="footer-brand" href="/">PageSignal</a><p>Open-source enterprise AI, domain engineering and developer tools.</p><nav aria-label="Footer navigation"><a href="/docs">Documentation</a><a href="/releases" aria-current="page">What’s New</a><a href="/community">Community</a><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><a href="/contact">Contact</a></nav></footer></body></html>\n`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const html=renderReleases(readFileSync('CHANGELOG.md','utf8'),JSON.parse(readFileSync('docs/releases.json','utf8')));if(process.argv.includes('--check')){if(readFileSync('web/releases.html','utf8')!==html)throw new Error('Run npm run releases:build');console.log('Release history matches changelog');}else{writeFileSync('web/releases.html',html);console.log('Generated web/releases.html');}}
