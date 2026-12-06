import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createReferenceServer} from './server.mjs';
test('all documented examples execute and docs are opt-in',async t=>{
 const spec=JSON.parse(readFileSync(new URL('./openapi.json',import.meta.url)));
 assert.equal(Object.keys(spec.paths).length,7);
 const server=createReferenceServer({authorize:()=>true,enableDocs:true});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(base+'/docs')).status,200);
 assert.equal((await(await fetch(base+'/openapi.json')).json()).openapi,'3.1.0');
 for(const [path,{post}] of Object.entries(spec.paths)){const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(post.requestBody.content['application/json'].example)});assert.equal(r.status,200,path);}
});
test('docs disabled by default',async t=>{const s=createReferenceServer({authorize:()=>false});await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>s.close(r)));assert.equal((await fetch('http://127.0.0.1:'+s.address().port+'/docs')).status,405);});
