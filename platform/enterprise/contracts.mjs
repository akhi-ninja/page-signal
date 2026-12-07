const nonempty=v=>typeof v==='string'&&v.trim().length>0;
export function createEvidence({documentId,page,label,value,excerpt=null}){
 if(!nonempty(documentId)||!Number.isSafeInteger(page)||page<1||!nonempty(label)||!nonempty(value)||!(excerpt===null||typeof excerpt==='string'))throw new TypeError('Invalid evidence');
 return {schemaVersion:'1.0',documentId,page,label,value,excerpt};
}
export function validateFields(record,profile){
 if(!record||typeof record!=='object'||Array.isArray(record)||!Array.isArray(profile))throw new TypeError('Invalid validation input');
 const findings=[],seen=new Set();
 for(const rule of profile){
 if(!nonempty(rule?.key)||seen.has(rule.key)||!['string','integer','boolean'].includes(rule.type)||typeof rule.required!=='boolean')throw new TypeError('Invalid field rule');
 seen.add(rule.key);
 const v=Object.hasOwn(record,rule.key)?record[rule.key]:undefined;
 if(v===undefined||v===null||v===''){if(rule.required)findings.push({key:rule.key,reason:'missing'});continue;}
 const valid=rule.type==='integer'?Number.isSafeInteger(v):rule.type==='string'?nonempty(v):typeof v==='boolean';
 if(!valid)findings.push({key:rule.key,reason:'invalid_type'});
 }
 return {schemaVersion:'1.0',findings,status:'needs_review'};
}
