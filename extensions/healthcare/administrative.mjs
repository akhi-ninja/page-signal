const required=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
const labels={'patient intake':'patient-intake','patient registration':'patient-intake','referral':'referral','prior authorization':'prior-authorization','explanation of benefits':'explanation-of-benefits','medical claim':'claim','lab report':'laboratory-report'};
export function classifyHealthcareDocument(result){
 const title=typeof result?.document_title==='string'?result.document_title.trim().toLowerCase():'';
 return {kind:Object.hasOwn(labels,title)?labels[title]:'unknown',status:'needs_review',sourceTitle:result?.document_title??null};
}
export function toPatientResource(reference){
 if(reference?.status!=='unverified')throw new TypeError('Expected unverified patient reference');
 return {resourceType:'Patient',identifier:[{system:required(reference.identifier?.system,'system'),value:required(reference.identifier?.value,'value')}]};
}
export function createProviderReference({id,name,npi}){
 id=required(id,'id');name=required(name,'name');
 if(npi!==undefined){
 if(typeof npi!=='string'||!/^\d{10}$/.test(npi))throw new TypeError('Invalid NPI format');
 const digits=[...'80840'+npi].reverse().map(Number);
 if(digits.reduce((s,d,i)=>s+(i%2?(d*2>9?d*2-9:d*2):d),0)%10!==0)throw new TypeError('Invalid NPI checksum');
 }
 return {schemaVersion:'1.0',id,name,...(npi===undefined?{}:{npi}),status:'unverified'};
}
