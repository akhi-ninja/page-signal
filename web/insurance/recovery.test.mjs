import test from 'node:test';
import assert from 'node:assert/strict';
import {runRecoveryDemo} from './recovery.mjs';
test('recovery, replay and revision fencing',async()=>{const r=await runRecoveryDemo();assert.equal(r.recovered.revision,2);assert.equal(r.status,'review_pending');assert.equal(r.replayIdentical,true);assert.equal(r.staleRejected,true);assert.equal(r.audit.length,3);assert.deepEqual(r.states.map(s=>s.revision),[0,1,2,3]);});
