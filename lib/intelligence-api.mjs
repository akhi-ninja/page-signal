import {createAgentRegistry,createSupervisor,classifyDocument} from '../extensions/agents/index.mjs';
import {createConnectorHub} from '../extensions/connectors/index.mjs';
import {providerCatalog} from '../extensions/connectors/catalog.mjs';
import {discoverPaths} from '../extensions/connectors/discovery.mjs';
import {validateRecord,reconcileField,evaluateRules} from '../extensions/connectors/intelligence.mjs';
import {mapConnectorFields} from '../extensions/connectors/index.mjs';
import {simulateCustomConnector} from '../extensions/connectors/custom.mjs';
const dataOperations=new Map([
 ['/api/v1/schema/discover',b=>({paths:discoverPaths(b.response)})],
 ['/api/v1/data/map',b=>({fields:mapConnectorFields(b.result,b.mappings),requiresReview:true})],
 ['/api/v1/data/transform',b=>simulateCustomConnector(b.config,b.response)],
 ['/api/v1/data/reconcile',b=>reconcileField(b)],
 ['/api/v1/data/validate',b=>{const issues=validateRecord(b.schema,b.record);return {valid:issues.length===0,issues};}],
 ['/api/v1/data/rules',b=>({results:evaluateRules(b),requiresReview:true})]
]);
const registry=createAgentRegistry();
registry.register({name:'document-classification',execute:({input})=>classifyDocument(input.text)});
const run=createSupervisor({registry,maxSteps:1,timeoutMs:1000});
const hub=createConnectorHub([{id:'sample-business',name:'Sample business',category:'Business intelligence',synthetic:true,execute:()=>({fields:[{key:'name',value:'Example Company',evidence:'Synthetic fixture: Example Company'}]})}]);
export const intelligencePaths=['/api/v1/agents','/api/v1/agents/execute','/api/v1/connectors','/api/v1/connectors/catalog','/api/v1/connectors/execute',...dataOperations.keys()];
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function intelligenceApi(request){
 const path=new URL(request.url).pathname;
 if(!intelligencePaths.includes(path))return json({error:'Not found'},404);
 const execute=path.endsWith('/execute')||dataOperations.has(path);
 if(request.method!==(execute?'POST':'GET'))return json({error:'Invalid method'},405);
 if(path==='/api/v1/agents')return json({mode:'deterministic',agents:registry.list()});
 if(path==='/api/v1/connectors')return json({mode:'synthetic',connectors:hub.list()});
 if(path==='/api/v1/connectors/catalog')return json({providers:providerCatalog});
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Expected application/json'},415);
 let body;
 try{
  const reader=request.body?.getReader();if(!reader)return json({error:'Missing body'},400);
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return json({error:'Body too large'},413);}chunks.push(value);}
  body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return json({error:'Invalid JSON'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid request'},400);
 if(dataOperations.has(path)){
  try{
   // Bound nested structures and array cardinality before SDK traversal.
   let count=0;
   function inspect(value,depth=0){
    if(++count>4000||depth>20)throw new RangeError('Input limit');
    if(typeof value==='number'&&!Number.isFinite(value))throw new TypeError('Nonfinite number');
    if(value&&typeof value==='object'){
     if(Array.isArray(value)&&value.length>200)throw new RangeError('Array limit');
     for(const key of Object.keys(value)){
      if(['__proto__','constructor','prototype'].includes(key))throw new TypeError('Reserved key');
      inspect(value[key],depth+1);
     }
    }
   }
   inspect(body);
   if(path==='/api/v1/schema/discover'&&!Object.hasOwn(body,'response'))throw new TypeError('Response required');
   if(path==='/api/v1/data/map'&&(!Array.isArray(body.result?.fields)||body.result.fields.some(f=>!f||typeof f.key!=='string'||!['string','number','boolean'].includes(typeof f.value)||typeof f.evidence!=='string'||!f.evidence.trim()||typeof f.source!=='string')))throw new TypeError('Invalid fields');
   const result=dataOperations.get(path)(body);
   const encoded=JSON.stringify(result);
   if(Buffer.byteLength(encoded)>262144)return json({error:'Result too large'},413);
   return json(result);
  }catch{return json({error:'Invalid data operation or limits exceeded'},400);}
 }
 try{
  if(path==='/api/v1/agents/execute'){
   if(body.agent!=='document-classification'||typeof body.input?.text!=='string'||body.input.text.length>20000)return json({error:'Unsupported agent or invalid text'},400);
   return json({mode:'deterministic',paidCalls:0,outputs:await run({input:{text:body.input.text},plan:[body.agent],signal:request.signal})});
  }
  if(body.connector!=='sample-business'||body.input?.synthetic!==true)return json({error:'Only synthetic sample-business is executable'},400);
  return json(await hub.test(body.connector,{synthetic:true}));
 }catch{return json({error:'Execution failed'},500);}
}
