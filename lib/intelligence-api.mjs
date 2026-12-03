import {createAgentRegistry,createSupervisor,classifyDocument} from '../extensions/agents/index.mjs';
import {createConnectorHub} from '../extensions/connectors/index.mjs';
import {providerCatalog} from '../extensions/connectors/catalog.mjs';
const registry=createAgentRegistry();
registry.register({name:'document-classification',execute:({input})=>classifyDocument(input.text)});
const run=createSupervisor({registry,maxSteps:1,timeoutMs:1000});
const hub=createConnectorHub([{id:'sample-business',name:'Sample business',category:'Business intelligence',synthetic:true,execute:()=>({fields:[{key:'name',value:'Example Company',evidence:'Synthetic fixture: Example Company'}]})}]);
export const intelligencePaths=['/api/v1/agents','/api/v1/agents/execute','/api/v1/connectors','/api/v1/connectors/catalog','/api/v1/connectors/execute'];
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function intelligenceApi(request){
 const path=new URL(request.url).pathname;
 if(!intelligencePaths.includes(path))return json({error:'Not found'},404);
 const execute=path.endsWith('/execute');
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
 try{
  if(path==='/api/v1/agents/execute'){
   if(body.agent!=='document-classification'||typeof body.input?.text!=='string'||body.input.text.length>20000)return json({error:'Unsupported agent or invalid text'},400);
   return json({mode:'deterministic',paidCalls:0,outputs:await run({input:{text:body.input.text},plan:[body.agent],signal:request.signal})});
  }
  if(body.connector!=='sample-business'||body.input?.synthetic!==true)return json({error:'Only synthetic sample-business is executable'},400);
  return json(await hub.test(body.connector,{synthetic:true}));
 }catch{return json({error:'Execution failed'},500);}
}
