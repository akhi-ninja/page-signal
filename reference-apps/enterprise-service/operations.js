const $=id=>document.getElementById(id);
let checkpoint=null,last=null,busy=false;
const buttons=[...document.querySelectorAll('button')];
function controls(){for(const b of buttons)b.disabled=busy;$('transition').disabled=busy||!checkpoint;$('replay-transition').disabled=busy||!last}
async function request(path,body){const r=await fetch('/v1/insurance/'+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+$('token').value},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json();if(!r.ok)throw Error(r.status+' '+(data.error??'Operation rejected'));return data}
function invalidate(){checkpoint=null;last=null;$('checkpoint').textContent='No checkpoint loaded';$('audit').textContent='';controls()}
function reset(){$('operator-audit').textContent='';invalidate();$('queue').replaceChildren();$('delivery').textContent='';$('instance').value='';$('dead').value=''}
$('instance').oninput=invalidate;$('token').oninput=reset;
async function read(){const r=await request('workflow',{operation:'read',instanceId:$('instance').value});checkpoint=r.instance;$('checkpoint').textContent=checkpoint.state+' · revision '+checkpoint.revision;$('audit').textContent=JSON.stringify(r.audit,null,2)}
async function queue(){const r=await request('outbox',{operation:'list'});$('queue').replaceChildren(...r.events.map(e=>{const tr=document.createElement('tr');for(const k of ['event_id','status','attempts','available_at','published_at','dead_at']){const td=document.createElement('td');td.textContent=e[k]??'—';tr.append(td)}return tr}))}
function action(id,fn){$(id).onclick=async()=>{if(busy)return;busy=true;controls();$('token').disabled=$('instance').disabled=true;try{await fn();$('status').textContent='Operation completed'}catch(e){$('status').textContent=e.message}finally{busy=false;$('token').disabled=$('instance').disabled=false;controls()}}}
action('clear',async()=>{$('token').value='';reset()});
action('start',async()=>{invalidate();const r=await request('workflow',{operation:'start'});$('instance').value=r.instance.id;await read()});
action('read',async()=>{invalidate();await read()});
action('transition',async()=>{if(!checkpoint)return;last={operation:'transition',instanceId:checkpoint.id,event:$('event').value,eventId:crypto.randomUUID(),expectedRevision:checkpoint.revision,occurredAt:new Date().toISOString()};checkpoint=null;await request('workflow',last);await read()});
action('replay-transition',async()=>{if(!last)return;await request('workflow',last);await read()});
action('refresh',queue);
action('dispatch',async()=>{if(!confirm('Dispatch one event using simulated delivery?'))return;const r=await request('outbox',{operation:'dispatch',scenario:$('scenario').value,confirm:true});$('delivery').textContent=r.status;await queue()});
action('replay',async()=>{if(!confirm('Requeue this dead event?'))return;const r=await request('outbox',{operation:'replay',eventId:$('dead').value,confirm:true});$('delivery').textContent=r.replayed?'Requeued':'Not requeued';await queue()});
controls();

action('operator-refresh',async()=>{const r=await request('outbox',{operation:'audit'});$('operator-audit').textContent=JSON.stringify(r.events,null,2)});
