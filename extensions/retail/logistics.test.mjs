import test from 'node:test';import assert from 'node:assert/strict';import {proposeWarehouseTransfer,allocateLandedCost} from './logistics.mjs';
const input={id:'T',fromWarehouseId:'A',toWarehouseId:'B',sku:'S',lotId:'L',quantity:3,movements:[{id:'R',warehouseId:'A',sku:'S',lotId:'L',quantity:5,kind:'receipt'}]};
test('transfer produces balanced proposed movements',()=>{const r=proposeWarehouseTransfer(input);assert.equal(r.status,'proposed');assert.deepEqual(r.movements.map(x=>x.kind),['issue','receipt']);});
test('insufficient stock and same warehouse',()=>{assert.equal(proposeWarehouseTransfer({...input,quantity:6}).status,'insufficient_stock');assert.throws(()=>proposeWarehouseTransfer({...input,toWarehouseId:'A'}));});
test('landed cost allocation conserves minor units',()=>{const r=allocateLandedCost({costMinor:100,lines:[{id:'A',weight:1},{id:'B',weight:1},{id:'C',weight:1}]});assert.deepEqual(r.allocations.map(x=>x.costMinor),[34,33,33]);});
