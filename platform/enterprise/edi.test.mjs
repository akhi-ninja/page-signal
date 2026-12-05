import test from 'node:test';import assert from 'node:assert/strict';import {parseEDI,findSegments} from './edi.mjs';
test('preserves empty elements and leading zeros',()=>{const s=parseEDI('ST*850*0001~BEG*00**123~');assert.deepEqual(s[1].elements,['00','','123']);assert.equal(findSegments(s,'ST')[0].elements[1],'0001');});
test('rejects invalid delimiters and segment limits',()=>{assert.throws(()=>parseEDI('ST*1~',{segment:'*'}));assert.throws(()=>parseEDI('ST*1~SE*2~',{maxSegments:1}));});
