import test from 'node:test';import assert from 'node:assert/strict';import {createClaimDraft,createPriorAuthorizationDraft} from './claims.mjs';
const base={id:'C',patientId:'P',payerId:'Y',providerId:'V',currency:'USD'};
const line={id:'1',serviceDate:'2026-01-01',codeSystem:'urn:synthetic',code:'TEST',amountMinor:100};
test('claim totals and draft status',()=>{const c=createClaimDraft({...base,lines:[line,{...line,id:'2'}]});assert.equal(c.totalMinor,200);assert.equal(c.status,'draft');});
test('duplicate lines and invalid dates rejected',()=>{assert.throws(()=>createClaimDraft({...base,lines:[line,line]}));assert.throws(()=>createClaimDraft({...base,lines:[{...line,serviceDate:'2026-02-30'}]}));});
test('authorization not submitted',()=>assert.equal(createPriorAuthorizationDraft({...base,serviceCode:'TEST',codeSystem:'urn:synthetic',serviceDate:'2026-01-01'}).status,'not_submitted'));
