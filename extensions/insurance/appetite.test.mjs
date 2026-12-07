import test from 'node:test';import assert from 'node:assert/strict';import {evaluateAppetite} from './appetite.mjs';
const p={id:'P',version:'1',allowedLines:['general-liability'],maxRevenueMinor:10000,currency:'USD'};
test('appetite candidate is not approval',()=>assert.equal(evaluateAppetite({lineOfBusiness:'general-liability',revenueMinor:10000,currency:'USD'},p).outcome,'candidate'));
test('missing currency is unknown',()=>assert.equal(evaluateAppetite({lineOfBusiness:'general-liability',revenueMinor:1},p).outcome,'unknown'));
test('outside appetite is reported',()=>assert.equal(evaluateAppetite({lineOfBusiness:'commercial-auto'},p).outcome,'outside_appetite'));
