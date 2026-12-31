// Industry-independent offline connector contract. No network or credentials.
const key=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(v);

// Recheck serialized or edited candidates with the same rules as provider output.
function indexFields(fields, connectorId, checkSource) {
 if (!Array.isArray(fields)) throw new TypeError('Fields must be an array');
 const byKey = new Map();
 for (const field of fields) {
  const { key: name, value, evidence, source } = field ?? {};
  if (!key(name) || !['string', 'number', 'boolean'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isFinite(value)) ||
      typeof evidence !== 'string' || !evidence.trim()) throw new TypeError('Invalid evidence');
  if (checkSource && source !== connectorId) throw new TypeError('Invalid field source');
  if (byKey.has(name)) throw new TypeError('Duplicate fields');
  byKey.set(name, { key: name, value, evidence, source: connectorId });
 }
 return byKey;
}

export function createConnectorHub(definitions){
 if(!Array.isArray(definitions))throw new TypeError('Definitions required');
 const registry=new Map();
 for(const d of definitions){
 if(!d||!key(d.id)||registry.has(d.id)||typeof d.name!=='string'||!d.name.trim()||typeof d.category!=='string'||d.synthetic!==true||typeof d.execute!=='function')throw new TypeError('Invalid synthetic connector');
 registry.set(d.id,{...d});
 }
 return Object.freeze({
 list:()=>Array.from(registry.values(),({id,name,category})=>({id,name,category,mode:'synthetic'})),
 async test(id,input){
 const d=registry.get(id);if(!d||input?.synthetic!==true)throw new TypeError('Synthetic connector and input required');
 let timer;const controller=new AbortController();
 try{
 const result=await Promise.race([Promise.resolve().then(()=>d.execute(input,controller.signal)),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('timeout'))},1000)})]);
 const fields = indexFields(result?.fields, id, false);
 return {connectorId:id,synthetic:true,status:'candidate',fields:[...fields.values()],requiresReview:true};
 }catch{return {connectorId:id,synthetic:true,status:'unavailable',fields:[],requiresReview:true}}finally{clearTimeout(timer)}
 }
 });
}
export function mapConnectorFields(result,mappings){
 if (result?.synthetic !== true || result.status !== 'candidate' || result.requiresReview !== true ||
     !key(result.connectorId) || !Array.isArray(mappings)) throw new TypeError('Candidate result and mappings required');
 const fields = indexFields(result.fields, result.connectorId, true);
 const seen = new Set();
 return Array.from(mappings, m => {
 if(!m||!key(m.source)||!key(m.target)||seen.has(m.target))throw new TypeError('Unique canonical target required');seen.add(m.target);
 const f = fields.get(m.source);
 return f?{...f,canonicalKey:m.target,status:'candidate'}:{canonicalKey:m.target,status:'missing'};
 });
}
