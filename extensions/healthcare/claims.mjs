const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new TypeError('Invalid service date');return v;};
export function createClaimDraft({id,patientId,payerId,providerId,currency,lines}){
 if(typeof currency!=='string'||! /^[A-Z]{3}$/.test(currency)||!Array.isArray(lines)||!lines.length)throw new TypeError('Invalid claim');
 const seen=new Set();let totalMinor=0;
 const items=lines.map(l=>{const id=str(l.id,'line id');if(seen.has(id))throw new TypeError('Duplicate line');seen.add(id);
 if(!Number.isSafeInteger(l.amountMinor)||l.amountMinor<0)throw new TypeError('Invalid amount');
 totalMinor+=l.amountMinor;if(!Number.isSafeInteger(totalMinor))throw new RangeError('Total overflow');
 return {id,serviceDate:date(l.serviceDate),codeSystem:str(l.codeSystem,'code system'),code:str(l.code,'code'),amountMinor:l.amountMinor};});
 return {schemaVersion:'1.0',id:str(id,'id'),patientId:str(patientId,'patient'),payerId:str(payerId,'payer'),providerId:str(providerId,'provider'),currency,lines:items,totalMinor,status:'draft'};
}
export function createPriorAuthorizationDraft({id,patientId,payerId,providerId,serviceCode,codeSystem,serviceDate}){
 return {schemaVersion:'1.0',id:str(id,'id'),patientId:str(patientId,'patient'),payerId:str(payerId,'payer'),providerId:str(providerId,'provider'),serviceCode:str(serviceCode,'service code'),codeSystem:str(codeSystem,'code system'),serviceDate:date(serviceDate),status:'not_submitted'};
}
