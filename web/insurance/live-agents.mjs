import {verifiedPages} from './ai-intake.mjs';
export const sampleText='COMMERCIAL PROPERTY APPLICATION\nNamed insured: Harbor Distribution LLC\nEffective date: 2027-01-01\nBusiness description: Wholesale distribution\nProperty address: 200 Sample Industrial Road';
export async function executeAgents(image,{fetcher=fetch,signal}={}){
 const response=await fetcher('/api/ai/extract',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({operation:'agent_studio',engine:'agents',image,text:sampleText})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Agent execution failed');
 if(data.engine!=='agents'||!Array.isArray(data.fields)||!Array.isArray(data.events))throw Error('Unexpected agent response');
 const pages=verifiedPages(data.fields.filter(f=>f.state==='filled').map(f=>({...f,source:{page:1,excerpt:f.evidence}})),[{page:1,text:sampleText}]);
 return {pages,classification:data.classification,events:data.events,issues:data.issues,status:data.status,usage:data.usage,durationMs:data.durationMs,remaining:response.headers.get('X-PageSignal-Requests-Remaining')};
}
export function sampleImage(){
 const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=800;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1400,800);ctx.fillStyle='#17132f';ctx.font='30px sans-serif';sampleText.split('\n').forEach((line,i)=>ctx.fillText(line,60,90+i*100));return canvas.toDataURL('image/jpeg',.9);
}
if(typeof document!=='undefined'&&document.getElementById('live-run')){
 const $=id=>document.getElementById(id);let latest=null;const image=sampleImage();$('live-image').src=image;
 $('live-apply').onclick=()=>{if(!latest||!latest.pages.some(p=>p.result.fields.length))return;if(!confirm('Replace the current submission with the fictional agent sample and reset review?'))return;window.dispatchEvent(new CustomEvent('pagesignal:agent-sample',{detail:{text:sampleText,pages:latest.pages}}))};$('live-run').onclick=async()=>{if(!$('live-consent').checked){$('live-status').textContent='Confirm paid AI processing first.';return}latest=null;$('live-apply').disabled=true;$('live-run').disabled=true;$('live-status').textContent='Executing authenticated agents…';$('live-output').textContent='';$('live-events').replaceChildren();try{const r=await executeAgents(image,{signal:AbortSignal.timeout(120000)});$('live-status').textContent='Completed · '+r.status+' · '+r.durationMs+' ms · quota remaining '+(r.remaining??'unknown');for(const e of r.events){const li=document.createElement('li');li.textContent=[e.kind,e.modelId,e.status,e.durationMs==null?'':e.durationMs+' ms'].filter(Boolean).join(' · ');$('live-events').append(li)}$('live-cost').textContent=r.usage?.estimatedCostUsd==null?'Unknown': '$'+r.usage.estimatedCostUsd.toFixed(6);latest=r;$('live-apply').disabled=!r.pages.some(p=>p.result.fields.length);$('live-output').textContent=JSON.stringify(r,null,2)}catch(e){$('live-status').textContent=e.message;$('live-cost').textContent='Unknown'}finally{$('live-run').disabled=false}};
}
