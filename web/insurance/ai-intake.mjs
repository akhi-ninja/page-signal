import {commercialProfile} from './engine/commercial.mjs';
export function verifiedPages(fields,pages){
 const aliases=new Set(commercialProfile('commercial-property').fields.flatMap(f=>f.aliases.map(a=>a.toLowerCase())));
 return pages.map(p=>({page:p.page,result:{fields:fields.filter(f=>typeof f.label==='string'&&aliases.has(f.label.toLowerCase())&&typeof f.value==='string'&&f.value.trim()&&f.source?.page===p.page&&typeof f.source.excerpt==='string'&&p.text.includes(f.source.excerpt)&&f.source.excerpt.includes(f.value)).map(f=>({label:f.label,value:f.value,state:'filled',evidence:f.source.excerpt}))}}));
}
export async function extractInsurance(pages,{fetcher=fetch,signal}={}){
 const response=await fetcher('/api/ai/extract',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({operation:'document_query',mode:'fields',question:'Extract literal string values for Named insured, Effective date, Business description, Mailing address, Property address. Preserve every conflicting candidate and exact source excerpt and page. Do not infer or normalize values.',context:'',pages})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'AI extraction failed');
 if(!Array.isArray(data.fields))throw Error('Invalid AI response');
 return {pages:verifiedPages(data.fields,pages),remaining:response.headers.get('X-PageSignal-Requests-Remaining')};
}
