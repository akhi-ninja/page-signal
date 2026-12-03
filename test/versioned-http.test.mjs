import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {workflowPaths} from '../lib/workflow-api.mjs';
import {intelligencePaths} from '../lib/intelligence-api.mjs';
const token='test-only-community-key-123456789';
async function start(t,mode){
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;await new Promise((resolve,reject)=>socket.close(e=>e?reject(e):resolve()));
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',PAGESIGNAL_AUTH_MODE:mode,PAGESIGNAL_API_KEY:token},stdio:['ignore','ignore','pipe']});
 let errors='';child.stderr.on('data',chunk=>{errors=(errors+chunk).slice(-4000);});
 const exited=once(child,'exit');
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await exited;}});
 const base='http://127.0.0.1:'+port;
 for(let i=0;i<100;i++){
  if(child.exitCode!==null)throw Error('Server exited: '+errors);
  try{await fetch(base+'/api/v1/agents',{signal:AbortSignal.timeout(500)});return base;}catch{await delay(100);}
 }
 throw Error('Server did not start: '+errors);
}
test('Community server authenticates every versioned route before dispatch',{timeout:30000},async t=>{
 const base=await start(t,'community');
 for(const path of [...workflowPaths,...intelligencePaths]){
  const response=await fetch(base+path);assert.equal(response.status,401,path);await response.text();
 }
 const bad=await fetch(base+'/api/v1/agents',{headers:{Authorization:'Bearer wrong'}});assert.equal(bad.status,401);await bad.text();
 for(const authorization of ['Bearer '+token,'Basic '+Buffer.from('pagesignal:'+token).toString('base64')]){
  const response=await fetch(base+'/api/v1/agents',{headers:{Authorization:authorization}});
  assert.equal(response.status,200);assert.deepEqual((await response.json()).agents,['document-classification']);
 }
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const response=await fetch(base+'/api/v1/schema/discover',{method:'POST',headers,body:JSON.stringify({response:{amount:42}})});
 assert.equal(response.status,200);assert.deepEqual((await response.json()).paths,[{path:['amount'],value:42}]);
 const oversized=await fetch(base+'/api/v1/schema/discover',{method:'POST',headers,body:JSON.stringify({response:'x'.repeat(66000)})});
 assert.equal(oversized.status,413);await oversized.text();
 const portal=await fetch(base+'/developers',{headers});assert.equal(portal.status,200);assert.match(await portal.text(),/Developer API explorer/);
});
test('Account mode does not expose Community versioned routes',{timeout:30000},async t=>{
 const base=await start(t,'accounts');
 for(const path of [...workflowPaths,...intelligencePaths]){
  const response=await fetch(base+path,{headers:{Authorization:'Bearer '+token}});
  assert.equal(response.status,404,path);await response.text();
 }
});
