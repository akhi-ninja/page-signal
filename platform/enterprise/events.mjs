const required=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v;};
export function createIntegrationEvent({id,type,source,subject,occurredAt,correlationId}){
 if(typeof occurredAt!=='string'||!Number.isFinite(Date.parse(occurredAt))||new Date(occurredAt).toISOString()!==occurredAt)throw new TypeError('Canonical UTC timestamp required');
 return {schemaVersion:'1.0',id:required(id,'id'),type:required(type,'type'),source:required(source,'source'),subject:required(subject,'subject'),occurredAt,correlationId:required(correlationId,'correlationId')};
}
