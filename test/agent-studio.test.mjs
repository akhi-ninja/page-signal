import test from 'node:test';
import assert from 'node:assert/strict';
import {runAgentDemo,handler} from '../api/agent-demo.mjs';
test('invoice and repair scenarios execute actual agent graph',async()=>{
 const invoice=await runAgentDemo('invoice');
 assert.equal(invoice.result.status,'completed');
 assert.equal(invoice.paidCalls,0);
 assert.equal(invoice.result.budget.calls,2);
 const repair=await runAgentDemo('repair');
 assert.equal(repair.result.pages[0].result.fields[0].evidence,'Total: 45.00');
 assert.equal(repair.result.budget.calls,3);
});
test('conflicting pages escalate instead of selecting a value',async()=>{
 const demo=await runAgentDemo('conflict');
 assert.equal(demo.result.status,'needs_review');
 assert.equal(demo.result.summary.fields[0].value,null);
 assert.equal(demo.result.summary.fields[0].status,'conflict');
});
test('demo endpoint rejects arbitrary input and writes',async()=>{
 assert.equal((await handler(new Request('https://example.test/api/agent-demo?scenario=custom'))).status,400);
 assert.equal((await handler(new Request('https://example.test/api/agent-demo',{method:'POST'}))).status,405);
});
