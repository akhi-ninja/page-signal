import { readFileSync, writeFileSync } from 'node:fs';
const escape = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inline = s => escape(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const lines = readFileSync('README.md','utf8').split('\n');
// The opening banner and badges are displayed on GitHub.
while (lines.includes('<!-- github-readme-header:start -->')) {
  const start = lines.indexOf('<!-- github-readme-header:start -->');
  const headerEnd = lines.indexOf('<!-- github-readme-header:end -->', start + 1);
  if (headerEnd === -1) throw new Error('Missing GitHub README header closing marker');
  lines.splice(start, headerEnd - start + 1);
}
const sections = [];
let body='', section=null;
for(let i=0;i<lines.length;) {
  const line=lines[i];
  if(line.startsWith('# ')){i++; continue;}
  if(line.startsWith('### ')){body+='<h3>'+escape(line.slice(4))+'</h3>';i++;continue;}
  const image=line.match(/^!\[([^\]]*)\]\(web\/((?:social\/)?[\w-]+\.(?:png|svg|webp))\)$/);
  if(image){
    body+='<img src="/'+escape(image[2])+'" alt="'+escape(image[1])+'" style="max-width:100%;height:auto">';
    i++;continue;
  }
  if(line.startsWith('## ')){
    if(section) body+='</section>';
    const title=line.slice(3), id=slug(title);
    sections.push({title,id});section=id;
    body+=`<section id="${id}" class="doc-section"><h2><a href="#${id}">${escape(title)}</a></h2>`;
    if(id==='pagesignal-sync') body+='<p><a href="/releases#sync-releases">PageSignal Sync release notes</a></p>';
    i++;continue;
  }
  if(line.startsWith('```')){
    const language=line.slice(3)||'text';let code='';i++;
    while(i<lines.length&&!lines[i].startsWith('```'))code+=lines[i++]+'\n';i++;
    body+=`<div class="code-block"><div class="code-head"><span>${escape(language)}</span><button type="button" class="copy" aria-label="Copy ${escape(language)} example">Copy</button></div><pre><code>${escape(code.trimEnd())}</code></pre></div>`;continue;
  }
  if(line.startsWith('|')){
    const rows=[];
    while(i<lines.length&&lines[i].startsWith('|')){rows.push(lines[i++].split('|').slice(1,-1).map(s=>s.trim()));}
    body+='<div class="table-wrap"><table><thead><tr>'+rows[0].map(c=>'<th scope="col">'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(2).map(r=>'<tr>'+r.map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';continue;
  }
  if(/^\d+\. /.test(line)){
    body+='<ol>';while(i<lines.length&&/^\d+\. /.test(lines[i]))body+='<li>'+inline(lines[i++].replace(/^\d+\. /,''))+'</li>';body+='</ol>';continue;
  }
  if(!line.trim()){i++;continue;}
  const text=[];while(i<lines.length&&lines[i].trim()&&!/^(#|```|\||\d+\. )/.test(lines[i]))text.push(lines[i++]);
  if(!text.length)throw new Error('Unsupported Markdown line: '+line);
  body+='<p>'+inline(text.join(' '))+'</p>';
}
if(section)body+='</section>';
const nav=sections.map(s=>`${s.id==='pagesignal-sync'?'<span class="nav-product">Other PageSignal products</span>':''}<a href="#${s.id}">${escape(s.title)}</a>`).join('');
const html=`<!doctype html>
<!-- Generated from README.md by scripts/build-docs.mjs. Do not edit directly. -->
<html lang="en"><head>
<!-- Google Tag Manager -->
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-MKHN9RHR"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<!-- End Google Tag Manager -->
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PageSignal Documentation | Enterprise AI, Domain Engineering and Developer Tools</title>
<meta name="description" content="Developer guides for enterprise AI, insurance, healthcare, retail, workflow orchestration, document intelligence and open-source SDKs.">
<meta name="keywords" content="PageSignal documentation, SDK integration, BuildTrial CLI">
<meta property="og:type" content="website">
<meta property="og:url" content="https://www.pagesignal.studio/docs">
<meta property="og:site_name" content="PageSignal">
<meta property="og:title" content="PageSignal Documentation | Enterprise AI, Domain Engineering and Developer Tools">
<meta property="og:description" content="Developer guides for enterprise AI, insurance, healthcare, retail, workflow orchestration, document intelligence and open-source SDKs.">
<meta property="og:image" content="https://www.pagesignal.studio/social/home.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="PageSignal — Open-source developer tools">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://www.pagesignal.studio/social/home.png">
<meta name="twitter:image:alt" content="PageSignal — Open-source developer tools">
<meta name="twitter:title" content="PageSignal Documentation | Enterprise AI, Domain Engineering and Developer Tools">
<meta name="twitter:description" content="Developer guides for enterprise AI, insurance, healthcare, retail, workflow orchestration, document intelligence and open-source SDKs.">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png"><link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest"><meta name="theme-color" content="#10122d"><link rel="canonical" href="https://www.pagesignal.studio/docs"><style>
:root{--ink:#191b3b;--muted:#606581;--brand:#5b21b6;--line:#e1e1f0;--mint:#f3efff;--bg:#f7f7fd}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:100px}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.75 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:var(--brand);text-underline-offset:3px}button,input{font:inherit}button,a,input{touch-action:manipulation}:focus-visible{outline:3px solid #8b5cf6;outline-offset:4px}.skip{position:fixed;top:-80px;left:12px;background:#fff;padding:10px;z-index:10}.skip:focus{top:8px}header{border-bottom:1px solid #443467;height:76px;position:sticky;top:0;z-index:5;background:linear-gradient(110deg,#10122d,#211341 65%,#101d3d);display:flex;align-items:center;justify-content:space-between;padding:0 clamp(20px,4vw,64px);color:#fff;gap:16px}header a{color:#fff;text-decoration:none}.brand{display:flex;gap:12px;align-items:center;font-weight:750;font-size:20px;letter-spacing:-.5px}.brand-logo{width:42px;height:42px;object-fit:contain;flex-shrink:0}.header-links{display:flex;align-items:center;gap:24px;font-size:13px}.header-links .open{background:linear-gradient(115deg,#7920c7,#4338ca 65%,#0369a1);color:#fff;padding:7px 15px;border-radius:7px;font-weight:700}.shell{max-width:1490px;margin:auto;display:grid;grid-template-columns:265px minmax(0,1fr);gap:60px;padding:38px 40px}.sidebar{position:sticky;top:108px;height:calc(100vh - 140px);overflow:auto;font-size:13px;padding-right:14px}.eyebrow{font-size:11px;font-weight:750;letter-spacing:1.8px;text-transform:uppercase;color:var(--brand)}.sidebar label{display:block;font-weight:650;margin:12px 0 5px}.sidebar input{width:100%;background:white;border:1px solid var(--line);border-radius:7px;padding:9px 11px;color:var(--ink)}.sidebar nav{display:grid;margin-top:20px;border-left:1px solid var(--line);gap:2px}.sidebar nav a{color:var(--muted);text-decoration:none;line-height:1.4;padding:9px 12px;border-left:2px solid transparent;margin-left:-1px}.nav-product{margin:12px 10px 4px;padding-top:12px;border-top:1px solid var(--line);font-weight:750;color:var(--brand);font-size:11px}.sidebar nav a:hover,.sidebar nav a.active{color:var(--brand);background:var(--mint);border-left-color:var(--brand);border-radius:0 6px 6px 0}.sidebar .resource{display:block;margin-top:18px;font-size:12px}.content{max-width:990px;min-width:0;padding-bottom:70px}.intro{padding:12px 0 25px;border-bottom:1px solid var(--line)}h1{font-size:clamp(35px,5vw,55px);line-height:1.12;letter-spacing:-2.5px;max-width:700px;margin:14px 0 18px}h2{font-size:25px;line-height:1.3;letter-spacing:-.8px;margin:0 0 20px}h2 a{color:inherit;text-decoration:none}h2 a:hover{color:var(--brand)}p{margin:14px 0}.intro p{font-size:17px;color:var(--muted);max-width:700px}.pills{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 8px}.pill{border:1px solid var(--line);border-radius:100px;font-size:11px;padding:3px 10px;background:#fff;color:var(--muted)}.quicklinks{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:25px}.quicklinks a{background:white;border:1px solid var(--line);border-radius:10px;padding:15px;text-decoration:none;color:var(--ink);font-weight:650}.quicklinks a:hover{border-color:var(--brand);background:var(--mint)}.quicklinks small{display:block;color:var(--muted);font-weight:400;font-size:12px;margin-top:3px}.doc-section{padding:38px 0;border-bottom:1px solid var(--line)}.doc-section[hidden],nav a[hidden]{display:none}.doc-section p{color:#444967}ol{padding-left:24px}li{padding-left:5px;margin:12px 0}.table-wrap{max-width:100%;overflow:auto;border:1px solid var(--line);border-radius:10px;margin:20px 0;background:white}table{border-collapse:collapse;width:100%;font-size:13px;text-align:left}td,th{padding:12px 16px;border-bottom:1px solid var(--line);vertical-align:top}th{background:#f0edfc;font-size:12px;font-weight:700;white-space:nowrap}tr:last-child td{border-bottom:0}.code-block{border:1px solid #393065;border-radius:10px;overflow:hidden;margin:20px 0;background:#10122d;color:#e7e3ff}.code-head{padding:8px 15px;background:#23203f;display:flex;justify-content:space-between;align-items:center;color:#c4b5fd;font-size:11px;text-transform:uppercase;letter-spacing:1px}.copy{padding:3px 10px;border:1px solid #7a6ca3;color:#ede9fe;background:transparent;border-radius:5px;cursor:pointer;font-size:11px;letter-spacing:0;text-transform:none}pre{margin:0;padding:18px;overflow:auto;font:12.5px/1.75 ui-monospace,SFMono-Regular,Consolas,monospace;tab-size:2}p code,li code,td code{background:#eeeafb;border-radius:4px;padding:2px 4px;font-size:.9em}#search-status{font-size:12px;color:var(--muted);min-height:21px;margin:6px 0}#empty-search{background:var(--mint);border-radius:10px;padding:20px}.menu-button{display:none;background:none;border:1px solid #8c83b5;border-radius:6px;color:#fff;padding:4px 9px}footer{margin-top:30px;color:var(--muted);font-size:12px}.intro p a{font-size:13px}@media(max-width:1000px){.shell{gap:30px;grid-template-columns:220px minmax(0,1fr);padding:25px}.header-links{gap:15px}}@media(max-width:760px){header{height:66px;padding:0 18px}.header-links .github-link{display:none}.shell{display:block;padding:22px 18px}.sidebar{display:none;height:auto;position:static;padding:0 0 24px}.sidebar.visible{display:block}.menu-button{display:inline-block}.quicklinks{grid-template-columns:1fr}.intro{padding-top:5px}h1{letter-spacing:-1.5px}.doc-section{padding:28px 0}td,th{padding:10px}.header-links{gap:10px}.header-links .open{padding:5px 9px}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media(max-width:540px){
  header{height:auto;min-height:88px;flex-wrap:wrap;justify-content:center;gap:6px;padding:8px 12px}
  .brand{font-size:17px;gap:8px}.brand-logo{width:30px;height:30px}
  .header-links{width:100%;justify-content:space-between;font-size:12px;gap:6px}
  .header-links .open,.menu-button{padding:4px 6px}
  .header-links .open{white-space:nowrap}
  .menu-button{font-size:inherit}
  #submission-sdks pre{white-space:pre-wrap;overflow-wrap:anywhere}
}
</style></head><body><a class="skip" href="#main">Skip to documentation</a><header><a class="brand" href="/"><img class="brand-logo" src="/pagesignal-icon-84.webp" width="42" height="42" alt="" aria-hidden="true">PageSignal</a><div class="header-links"><button class="menu-button" id="menu" aria-expanded="false" aria-controls="sidebar">Contents</button><a href="/releases">What’s New</a><a class="github-link" href="https://github.com/akhi-ninja/page-signal">GitHub ↗</a><a class="open" href="/extractor">Open workspace →</a></div></header><div class="shell"><aside class="sidebar" id="sidebar"><div class="eyebrow">Documentation</div><label for="search">Find a topic</label><input id="search" type="search" placeholder="Search docs…" autocomplete="off"><p id="search-status" role="status" aria-live="polite"></p><nav aria-label="Documentation sections">${nav}</nav><a class="resource" href="/openapi.json" download="pagesignal-openapi.json">↓ Download OpenAPI 3.1</a></aside><main class="content" id="main"><div class="intro"><div class="eyebrow">Guides &amp; API reference</div><h1>Build enterprise AI<br>and domain workflows.</h1><p>Explore reusable industry modules, durable workflows, document intelligence and developer tools.</p><div class="pills"><span class="pill">Community ${JSON.parse(readFileSync('package.json','utf8')).version}</span><span class="pill">MIT open source</span><span class="pill">Node.js · React · HTTP API</span></div><div class="quicklinks"><a href="#pagesignal-enterprise">Enterprise framework ↗<small>Domain modules, rules and durable workflows</small></a><a href="#web-ui-walkthrough">Use the workspace ↗<small>Upload, identify, review &amp; export</small></a><a href="#api-extract-one-page">Call the API ↗<small>Requests, responses &amp; errors</small></a><a href="#core-package">Integrate a package ↗<small>Core engine, SDK &amp; native frameworks</small></a></div></div><p id="empty-search" hidden>No matching sections. Try “fields”, “React”, or “limits”.</p>${body}<footer><a href="/releases">What’s New</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/contact">Contact</a><p>PageSignal Community · Built in the open.</p><p>Packages: <a href="https://www.npmjs.com/package/@pagesignal/core">Core on npm ↗</a> · <a href="https://www.npmjs.com/package/@pagesignal/sdk">SDK on npm ↗</a> · <a href="https://www.npmjs.com/package/@pagesignal/react">React on npm ↗</a> · <a href="https://www.npmjs.com/package/@pagesignal/angular">Angular on npm ↗</a> · <a href="https://www.npmjs.com/package/@pagesignal/vue">Vue on npm ↗</a></p><a href="https://github.com/akhi-ninja/page-signal/issues">Suggest a documentation improvement ↗</a></footer></main></div><script>
const sections=[...document.querySelectorAll('.doc-section')], links=[...document.querySelectorAll('.sidebar nav a')];
document.getElementById('search').addEventListener('input',event=>{const term=event.target.value.trim().toLowerCase();let count=0;sections.forEach((section,index)=>{const show=!term||section.textContent.toLowerCase().includes(term);section.hidden=!show;links[index].hidden=!show;if(show)count++;});document.getElementById('search-status').textContent=term?count+' matching section'+(count===1?'':'s'):'';document.getElementById('empty-search').hidden=count!==0;});
document.querySelectorAll('.copy').forEach(button=>button.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(button.closest('.code-block').querySelector('code').textContent);button.textContent='Copied';}catch{button.textContent='Select code to copy';}setTimeout(()=>button.textContent='Copy',2000);}));
const menu=document.getElementById('menu'),sidebar=document.getElementById('sidebar');menu.addEventListener('click',()=>{const open=sidebar.classList.toggle('visible');menu.setAttribute('aria-expanded',String(open));});links.forEach(link=>link.addEventListener('click',()=>{document.getElementById('search').value='';document.getElementById('search').dispatchEvent(new Event('input'));sidebar.classList.remove('visible');menu.setAttribute('aria-expanded','false');}));
const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){links.forEach(link=>link.classList.toggle('active',link.hash==='#'+entry.target.id));}},{rootMargin:'-85px 0px -65% 0px'});sections.forEach(section=>observer.observe(section));
</script></body></html>\n`;
if(process.argv.includes('--check')){if(readFileSync('web/docs.html','utf8')!==html)throw new Error('Run npm run docs:build to update web/docs.html');console.log('Documentation matches README.md');}
else{writeFileSync('web/docs.html',html);console.log('Generated web/docs.html');}
