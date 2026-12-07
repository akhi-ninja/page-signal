import test from 'node:test';import assert from 'node:assert/strict';import {createIntegrationEvent} from './events.mjs';
const input={id:'E',type:'claim.drafted',source:'healthcare',subject:'C',occurredAt:'2026-01-01T00:00:00.000Z',correlationId:'R'};
test('event retains correlation without payload',()=>{assert.deepEqual(createIntegrationEvent(input),{schemaVersion:'1.0',...input});});
test('invalid timestamp and missing correlation rejected',()=>{assert.throws(()=>createIntegrationEvent({...input,occurredAt:'yesterday'}));assert.throws(()=>createIntegrationEvent({...input,correlationId:''}));});
