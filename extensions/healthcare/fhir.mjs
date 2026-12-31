const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v;};
const ref=(type,id)=>{if(typeof id!=='string'||! /^[A-Za-z0-9.-]{1,64}$/.test(id)||id.trim()!==id)throw new TypeError('Invalid FHIR logical ID');return {reference:type+'/'+id};};
function date(value, label = 'date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new TypeError('Invalid ' + label);
  }
  return value;
}
export function toCoverageResource(c){
 if(c?.status!=='unverified')throw new TypeError('Expected unverified coverage');
 const start=date(c.period?.start),end=c.period?.end===undefined?undefined:date(c.period.end);if(end!==undefined&&end<start)throw new TypeError('Invalid period');
 return {resourceType:'Coverage',status:'draft',beneficiary:ref('Patient',c.patientId),payor:[ref('Organization',c.payerId)],subscriberId:str(c.memberId,'member'),period:{start,...(end===undefined?{}:{end})}};
}
export function toClaimResource(c,{claimType,priority,minorUnitDigits}){
 if(c?.status!=='draft'||!Array.isArray(c.lines)||!c.lines.length||!Number.isSafeInteger(minorUnitDigits)||minorUnitDigits<0||minorUnitDigits>3||typeof c.currency!=='string'||! /^[A-Z]{3}$/.test(c.currency))throw new TypeError('Invalid claim mapping');
 const coding=x=>({coding:[{system:str(x?.system,'system'),code:str(x?.code,'code')}]});
 let total=0;const item=c.lines.map((l,i)=>{if(!Number.isSafeInteger(l.amountMinor)||l.amountMinor<0)throw new TypeError('Invalid amount');total+=l.amountMinor;if(!Number.isSafeInteger(total))throw new RangeError('Total overflow');return {sequence:i+1,productOrService:coding({system:l.codeSystem,code:l.code}),servicedDate:date(l.serviceDate,'service date'),net:{value:l.amountMinor/10**minorUnitDigits,currency:c.currency}};});
 if(total!==c.totalMinor)throw new TypeError('Claim total mismatch');
 return {resourceType:'Claim',status:'draft',use:'claim',type:coding(claimType),priority:coding(priority),patient:ref('Patient',c.patientId),provider:ref('Organization',c.providerId),insurer:ref('Organization',c.payerId),item,total:{value:total/10**minorUnitDigits,currency:c.currency}};
}
