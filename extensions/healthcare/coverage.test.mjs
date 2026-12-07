import test from 'node:test';import assert from 'node:assert/strict';import {createCoverageReference,createEligibilityRequest,toOrganizationResource} from './coverage.mjs';
const input={id:'C1',patientId:'P1',payerId:'O1',memberId:'SYN-1',start:'2026-01-01'};
test('coverage is unverified and request not submitted',()=>{const coverage=createCoverageReference(input);assert.equal(coverage.status,'unverified');assert.equal(createEligibilityRequest({id:'E1',coverage,serviceDate:'2026-02-01'}).status,'not_submitted');});
test('reject impossible or reversed dates',()=>{assert.throws(()=>createCoverageReference({...input,start:'2026-02-30'}));assert.throws(()=>createCoverageReference({...input,end:'2025-12-31'}));});
test('organization mapping',()=>assert.equal(toOrganizationResource({identifierSystem:'urn:test',identifierValue:'O1',name:'Synthetic payer'}).resourceType,'Organization'));
