import test from 'node:test';import assert from 'node:assert/strict';import {readX12Transaction,readRetailTransaction} from './edi-x12.mjs';
test('extract retail references',()=>{for(const [type,header,ref] of [['850','BEG*00*NE*PO1','PO1'],['810','BIG*20260101*INV1','INV1'],['856','BSN*00*SHIP1','SHIP1']])assert.equal(readRetailTransaction('ST*'+type+'*0001~'+header+'~SE*3*0001~').reference,ref);});
test('reject control mismatch and wrong count',()=>{assert.throws(()=>readX12Transaction('ST*850*1~SE*2*2~'));assert.throws(()=>readX12Transaction('ST*850*1~SE*3*1~'));});
test('reject nested transactions and duplicate headers',()=>{assert.throws(()=>readX12Transaction('ST*850*1~ST*850*2~SE*3*1~'));assert.throws(()=>readRetailTransaction('ST*850*1~BEG*00*NE*A~BEG*00*NE*B~SE*4*1~'));});
