// Pure evidence normalization; no network, persistence or model calls.
export function normalizeDocuments(documents, profile) {
 if (!Array.isArray(documents)) throw new TypeError('documents must be an array');
 const ids=new Set(), evidence=[];
 const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
 for(const d of documents){
  if(typeof d?.id!=='string'||!d.id.trim()||ids.has(d.id)||!Array.isArray(d.pages)) throw new TypeError('Invalid or duplicate document');
  ids.add(d.id); const pages=new Set();
  for(const p of d.pages){
   if(!Number.isSafeInteger(p?.page)||p.page<1||pages.has(p.page)||!Array.isArray(p.result?.fields)) throw new TypeError('Invalid or duplicate page');
   pages.add(p.page);
   for(const f of p.result.fields){
    if(typeof f?.label!=='string') throw new TypeError('Invalid field label');
    if(f.state==='filled'&&typeof f.value==='string'&&f.value.trim()) evidence.push({documentId:d.id,page:p.page,label:f.label,value:f.value.trim(),excerpt:typeof f.evidence==='string'?f.evidence:null});
   }
  }
 }
 const fields=Object.create(null),findings=[];
 for(const [key,aliases] of Object.entries(profile)){
  const sources=evidence.filter(e=>aliases.some(a=>norm(a)===norm(e.label)));
  const values=[...new Set(sources.map(e=>e.value))];
  fields[key]={value:values.length===1?values[0]:null,sources};
  if(values.length!==1) findings.push({key,reason:values.length?'conflict':'missing'});
  else if(!sources.some(e=>e.excerpt?.trim())) findings.push({key,reason:'missing_evidence'});
 }
 return {schemaVersion:'1.0',fields,findings,status:'needs_review'};
}
