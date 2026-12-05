const required=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new TypeError('Invalid date');return v;};
export function createCoverageReference({id,patientId,payerId,memberId,start,end}){
 start=date(start);if(end!==undefined){end=date(end);if(end<start)throw new TypeError('Invalid coverage period');}
 return {schemaVersion:'1.0',id:required(id,'id'),patientId:required(patientId,'patientId'),payerId:required(payerId,'payerId'),memberId:required(memberId,'memberId'),period:{start,...(end===undefined?{}:{end})},status:'unverified'};
}
export function createEligibilityRequest({id,coverage,serviceDate}){
 if(coverage?.status!=='unverified')throw new TypeError('Expected coverage reference');
 return {schemaVersion:'1.0',id:required(id,'id'),coverageId:required(coverage.id,'coverageId'),patientId:required(coverage.patientId,'patientId'),payerId:required(coverage.payerId,'payerId'),serviceDate:date(serviceDate),status:'not_submitted'};
}
export function toOrganizationResource({identifierSystem,identifierValue,name}){
 return {resourceType:'Organization',identifier:[{system:required(identifierSystem,'system'),value:required(identifierValue,'value')}],name:required(name,'name')};
}
