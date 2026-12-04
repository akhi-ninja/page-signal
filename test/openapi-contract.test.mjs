import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {workflowApi,workflowPaths} from '../lib/workflow-api.mjs';
import {intelligenceApi,intelligencePaths} from '../lib/intelligence-api.mjs';
const spec=JSON.parse(await readFile(new URL('../web/openapi.json',import.meta.url),'utf8'));
// Deliberately limited JSON Schema subset. Fail on unsupported keywords rather than silently ignoring constraints.
function matches(s,v){
 const supported=['$ref','type','properties','required','items','enum','const','anyOf','oneOf','minimum','maximum','minItems','maxItems','minLength','maxLength','pattern','format','maxProperties','description','additionalProperties'];
 for(const k of Object.keys(s))assert.ok(supported.includes(k),'Unsupported schema keyword: '+k);
 if(s.$ref){assert.ok(s.$ref.startsWith('#/'));const target=s.$ref.slice(2).split('/').reduce((o,k)=>o?.[k.replaceAll('~1','/').replaceAll('~0','~')],spec);assert.ok(target,s.$ref);if(!matches(target,v))return false;}
 const type=v===null?'null':Array.isArray(v)?'array':typeof v;
 if(s.type&&![s.type].flat().some(t=>t===type||(t==='integer'&&Number.isInteger(v))))return false;
 if('const' in s&&!Object.is(s.const,v))return false;
 if(s.enum&&!s.enum.includes(v))return false;
 if(s.anyOf&&!s.anyOf.some(x=>matches(x,v)))return false;
 if(s.oneOf&&s.oneOf.filter(x=>matches(x,v)).length!==1)return false;
 if(type==='object'){
  if(s.required?.some(k=>!Object.hasOwn(v,k)))return false;
  if(s.maxProperties!==undefined&&Object.keys(v).length>s.maxProperties)return false;
  for(const [k,x] of Object.entries(v)){if(Object.hasOwn(s.properties??{},k)){if(!matches(s.properties[k],x))return false;}else if(s.additionalProperties===false)return false;else if(typeof s.additionalProperties==='object'&&!matches(s.additionalProperties,x))return false;}
 }
 if(type==='array'&&((s.minItems!==undefined&&v.length<s.minItems)||(s.maxItems!==undefined&&v.length>s.maxItems)||(s.items&&!v.every(x=>matches(s.items,x)))))return false;
 if(s.format){assert.equal(s.format,'uri','Unsupported format');if(type==='string'){try{new URL(v);}catch{return false;}}}
 if(type==='string'&&((s.minLength!==undefined&&[...v].length<s.minLength)||(s.maxLength!==undefined&&[...v].length>s.maxLength)||(s.pattern&&!new RegExp(s.pattern).test(v))))return false;
 if(type==='number'&&((s.minimum!==undefined&&v<s.minimum)||(s.maximum!==undefined&&v>s.maximum)))return false;
 return true;
}
const definition={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}},{id:'end',type:'output',config:{}}],edges:[{source:'start',target:'end'}]};
const schema={id:'sample',version:1,fields:[{key:'amount',type:'number',description:'Amount',required:true}]};
const fixtures={
 'workflows/node-types':null,'workflows/templates':null,'workflows/validate':{definition},'workflows/execute':{definition,input:{amount:42}},
 agents:null,'agents/execute':{agent:'document-classification',input:{text:'INVOICE'}},
 connectors:null,'connectors/catalog':null,'connectors/execute':{connector:'sample-business',input:{synthetic:true}},
 'schema/discover':{response:{amount:42}},
 'data/map':{result:{synthetic:true,status:'candidate',fields:[{key:'name',value:'Example Company',evidence:'Synthetic fixture',source:'sample-business'}]},mappings:[{source:'name',target:'company_name'}]},
 'data/transform':{config:{id:'sample',name:'Sample',method:'GET',endpoint:'https://example.invalid/',mappings:[{key:'amount',path:'data.amount'}]},response:{data:{amount:42}}},
 'data/reconcile':{field:{key:'amount',type:'number'},sourcePriority:['a'],candidates:[{field:'amount',value:42,source:'a',evidence:'42'}]},
 'data/validate':{schema,record:{amount:42}},
 'data/rules':{schema,record:{amount:42},rules:[{id:'limit',all:[{field:'amount',op:'gt',value:40}],action:'refer'}]}
};
test('versioned OpenAPI paths match runtime route inventory',()=>{
 assert.equal(spec.openapi,'3.1.0');
 assert.deepEqual(Object.keys(spec.paths).filter(p=>p.startsWith('/api/v1/')).sort(),[...workflowPaths,...intelligencePaths].sort());
 assert.deepEqual(Object.keys(fixtures).map(p=>'/api/v1/'+p).sort(),[...workflowPaths,...intelligencePaths].sort());
 const ids=Object.values(spec.paths).flatMap(p=>Object.values(p).map(o=>o.operationId));assert.ok(ids.every(Boolean));assert.equal(new Set(ids).size,ids.length);
});
for(const [route,body] of Object.entries(fixtures))test('OpenAPI contract: '+route,async()=>{
 const path='/api/v1/'+route,method=body===null?'get':'post',op=spec.paths[path][method];
 assert.ok(op);
 const handler=route.startsWith('workflows/')?workflowApi:intelligenceApi;
 const call=payload=>handler(new Request('https://example.test'+path,body===null?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}));
 if(body!==null)assert.ok(matches(op.requestBody.content['application/json'].schema,body),'Request contract mismatch');
 const response=await call(body);assert.equal(response.status,200);
 const result=await response.json();assert.ok(matches(op.responses['200'].content['application/json'].schema,result),'Response contract mismatch: '+JSON.stringify(result).slice(0,1000));
 if(body!==null){
  const invalid=await call({});assert.equal(invalid.status,400);
  assert.ok(matches(op.responses['400'].content['application/json'].schema,await invalid.json()),'Error contract mismatch');
 }
});
test('schema checks reject missing properties and incorrect primitive types',()=>{
 assert.equal(matches({type:'string',format:'uri'},'not a URI'),false);
 assert.equal(matches({type:'string',format:'uri'},'https://example.invalid/'),true);
 assert.equal(matches({type:'object',required:['x']},{}),false);
 assert.equal(matches({type:'array',items:{type:'number'}},['42']),false);
 assert.equal(matches({oneOf:[{type:'number'},{type:'integer'}]},42),false);
});
