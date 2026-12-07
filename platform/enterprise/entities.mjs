const norm=v=>typeof v==='string'?v.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' '):'';
export function matchEntities(query,candidates,fields){
 if(!query||!Array.isArray(candidates)||!Array.isArray(fields)||!fields.length||fields.some(f=>typeof f!=='string'||!f.trim())||new Set(fields).size!==fields.length)throw new TypeError('Invalid matching input');
 const ids=new Set(),matches=[];
 for(const c of candidates){
 if(typeof c?.id!=='string'||!c.id.trim()||ids.has(c.id))throw new TypeError('Invalid candidate ID');ids.add(c.id);
 if(fields.every(f=>Object.hasOwn(query,f)&&Object.hasOwn(c,f)&&norm(query[f])&&norm(query[f])===norm(c[f])))matches.push(c.id);
 }
 return {schemaVersion:'1.0',candidateIds:matches,outcome:matches.length===1?'candidate':matches.length?'ambiguous':'no_match',status:'needs_review'};
}
