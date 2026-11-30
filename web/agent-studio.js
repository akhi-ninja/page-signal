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
