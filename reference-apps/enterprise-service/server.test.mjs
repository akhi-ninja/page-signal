import test from 'node:test';import assert from 'node:assert/strict';import {createReferenceServer,tokenAuthorizer} from './server.mjs';
test('reference server routes and scope denial',async t=>{
 const token='synthetic-test-token-01234567890123456789';
 const server=createReferenceServer({authorize:tokenAuthorizer(token,['retail:cost'])});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port;
 const post=(path,body,auth=token)=>fetch(url+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+auth},body:JSON.stringify(body)});
 const result=await post('/v1/retail/landed-cost',{costMinor:5,lines:[{id:'A',weight:1},{id:'B',weight:1}]});
 assert.equal(result.status,200);assert.deepEqual((await result.json()).allocations.map(x=>x.costMinor),[3,2]);
 assert.equal((await post('/v1/retail/landed-cost',{},'wrong')).status,403);
 assert.equal((await post('/v1/healthcare/claims/draft',{})).status,403);
 assert.equal((await post('/v1/retail/landed-cost',{})).status,400);
});
