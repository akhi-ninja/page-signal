import test from 'node:test';import assert from 'node:assert/strict';import {toCoverageResource,toClaimResource} from './fhir.mjs';import {createClaimDraft} from './claims.mjs';import {createCoverageReference} from './coverage.mjs';
test('coverage remains draft',()=>{const c=createCoverageReference({id:'C',patientId:'P',payerId:'Y',memberId:'M',start:'2026-01-01'});assert.equal(toCoverageResource(c).status,'draft');});
test('claim maps money and caller supplied coding',()=>{const c=createClaimDraft({id:'C',patientId:'P',payerId:'Y',providerId:'V',currency:'USD',lines:[{id:'L',serviceDate:'2026-01-01',codeSystem:'urn:test',code:'S',amountMinor:1234}]});const options={claimType:{system:'urn:test',code:'professional'},priority:{system:'urn:test',code:'normal'},minorUnitDigits:2};assert.equal(toClaimResource(c,options).total.value,12.34);assert.throws(()=>toClaimResource({...c,totalMinor:1},options));});

test('claim mapping revalidates service dates on every draft line', () => {
  const line = {id:'1', serviceDate:'2024-02-29', codeSystem:'urn:test', code:'S', amountMinor:100};
  const draft = createClaimDraft({
    id:'C', patientId:'P', payerId:'Y', providerId:'V', currency:'USD',
    lines:[line, {...line, id:'2', serviceDate:'2024-03-01'}]
  });
  const options = {
    claimType:{system:'urn:test', code:'professional'},
    priority:{system:'urn:test', code:'normal'},
    minorUnitDigits:2
  };
  assert.equal(toClaimResource(draft, options).item[0].servicedDate, '2024-02-29');
  for (const invalid of ['2026-02-30', '2026-02-29', '2026-13-01', '2026-2-01', '2026-01-01T00:00:00Z']) {
    draft.lines[1].serviceDate = invalid;
    assert.throws(() => toClaimResource(draft, options), TypeError, invalid);
  }
});
