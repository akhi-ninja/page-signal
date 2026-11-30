const $=id=>document.getElementById(id);
let latest;
function row(parent,text,cls='row'){const el=document.createElement('div');el.className=cls;el.textContent=text;parent.append(el);}
$('run').addEventListener('click',async()=>{
 $('run').disabled=true;$('results').hidden=true;latest=null;$('status').textContent='Executing synthetic workflow…';
 try{
  const response=await fetch('/api/agent-demo?scenario='+encodeURIComponent($('scenario').value),{cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('Demo unavailable ('+response.status+')');
  latest=await response.json();
  const {result,events,durationMs}=latest;
  $('metrics').replaceChildren();$('events').replaceChildren();$('pages').replaceChildren();
  for(const [label,value] of [['Status',result.status],['Pages',result.pages.length],['Mock model calls',events.length],['Paid calls',latest.paidCalls],['Execution time',durationMs+' ms']]){
   const el=document.createElement('div');el.className='metric';el.textContent=label;const strong=document.createElement('strong');strong.textContent=value;el.append(strong);$('metrics').append(el);
  }
  for(const event of events)row($('events'),event.kind+' · '+event.status+' · '+event.durationMs+' ms');
  for(const page of result.pages){
   row($('pages'),'Page '+page.pageNumber+' · '+(page.issues.join(', ')||'No page issues'));
   for(const field of page.result.fields)row($('pages'),field.label+': '+(field.value??'Unreadable')+' | Evidence: '+(field.evidence??'None'));
  }
  $('json').textContent=JSON.stringify(latest,null,2);$('results').hidden=false;$('status').textContent='Synthetic execution finished.';
 }catch(error){$('status').textContent=error.message;}finally{$('run').disabled=false;}
});
$('download').addEventListener('click',()=>{if(!latest)return;const url=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='pagesignal-agent-demo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

let liveReport=[];
$('live-run').addEventListener('click',async()=>{
 if(!window.PageSignalAccount){$('live-status').textContent='Account service is loading. Please retry.';return;}
 if(!await window.PageSignalAccount.ensureSignedIn())return;
 const file=$('live-file').files[0],engines=[...document.querySelectorAll('input[name="engine"]:checked')].map(e=>e.value);
 if(!file||!['image/jpeg','image/png'].includes(file.type)||file.size>10000000||!engines.length||!$('live-consent').checked){$('live-status').textContent='Choose a JPEG or PNG under 10 MB, engines, and confirm consent.';return;}
 $('live-run').disabled=true;$('live-download').hidden=true;$('live-results').replaceChildren();liveReport=[];
 try{
  const status=await fetch('/api/ai/status',{cache:'no-store'});const account=await status.json();
  if(!status.ok||!account.user)throw new Error('Sign in using the account button first.');
  const bitmap=await createImageBitmap(file);const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const image=canvas.toDataURL('image/jpeg',.85),text=$('live-text').value;
  if(image.length>3800000)throw new Error('Rendered image exceeds the request limit.');
  for(const engine of engines){
   $('live-status').textContent='Running '+engine+'…';
   const start=performance.now();const card=document.createElement('section');card.className='panel';$('live-results').append(card);
   const heading=document.createElement('h2');heading.textContent=engine;card.append(heading);
   try{
    const response=await fetch('/api/ai/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'agent_studio',engine,image,text}),signal:AbortSignal.timeout(120000)});
    const result=await response.json();
    if(!response.ok)throw Object.assign(new Error(result.error||'Request failed'),{status:response.status});
    const metric=name=>{const value=response.headers.get('X-PageSignal-'+name);return value===null?null:Number(value);};
    const record={engine,latencyMs:Math.round(performance.now()-start),modelCalls:result.usage?.requests??metric('Model-Calls')??(engine==='pipeline'?1:null),estimatedCostUsd:result.usage?.estimatedCostUsd??metric('Estimated-Cost-Usd'),tokenUsage:result.usage?.tokenUsage??{inputTokens:metric('Input-Tokens'),outputTokens:metric('Output-Tokens')},result};
    liveReport.push(record);row(card,'Latency: '+record.latencyMs+' ms | Calls: '+(record.modelCalls??'Unknown')+' | Estimated cost: '+(record.estimatedCostUsd??'Unknown'));
    for(const field of result.fields??[])row(card,field.label+': '+(field.value??'Unreadable')+' | Evidence: '+(field.evidence??'None'));
    const pre=document.createElement('pre');pre.textContent=JSON.stringify(record,null,2);card.append(pre);
   }catch(error){row(card,error.message);liveReport.push({engine,error:error.message});if([401,403,429,503].includes(error.status)||error.name==='TimeoutError')break;}
  }
  $('live-status').textContent='Execution finished. Review differences against the original document.';$('live-download').hidden=!liveReport.length;
 }catch(error){$('live-status').textContent=error.message;}finally{$('live-run').disabled=false;}
});
$('live-download').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(liveReport,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='pagesignal-live-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

function mode(){const live=location.hash==='#live';$('playground').hidden=live;$('live').hidden=!live;for(const a of document.querySelectorAll('[data-mode]'))a.setAttribute('aria-current',String(a.dataset.mode===(live?'live':'playground')));}
window.addEventListener('hashchange',mode);mode();
let previewURL;
$('live-file').addEventListener('change',()=>{
 if(previewURL)URL.revokeObjectURL(previewURL);
 const f=$('live-file').files[0];$('file-preview').hidden=true;$('file-preview').removeAttribute('src');$('file-name').textContent=f?f.name:'';
 if(f&&['image/jpeg','image/png'].includes(f.type)&&f.size<=10000000){previewURL=URL.createObjectURL(f);$('file-preview').src=previewURL;$('file-preview').hidden=false;}
});
window.pageSignalHasDocuments=()=>Boolean($('live-file').files.length||liveReport.length);
