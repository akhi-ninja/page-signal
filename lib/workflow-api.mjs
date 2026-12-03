import {createWorkflowRegistry,validateWorkflow} from '../extensions/orchestrator/workflow-definition.mjs';
import {executeWorkflow} from '../extensions/orchestrator/workflow-execution.mjs';
const prefix='/api/v1/workflows/';
export const workflowPaths=['node-types','templates','validate','execute'].map(x=>prefix+x);
const registry=()=>createWorkflowRegistry()
 .register('input',{validate:c=>Object.keys(c),execute:({input})=>input})
 .register('output',{validate:c=>Object.keys(c),execute:({inputs})=>inputs});
const template={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}},{id:'end',type:'output',config:{}}],edges:[{source:'start',target:'end'}]};
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
export async function workflowApi(request){
 const action=new URL(request.url).pathname.slice(prefix.length);
 if(!workflowPaths.includes(new URL(request.url).pathname))return json({error:'Not found'},404);
 const read=['node-types','templates'].includes(action);
 if(request.method!==(read?'GET':'POST'))return json({error:'Invalid method'},405);
 if(action==='node-types')return json({mode:'synthetic',types:registry().list()});
 if(action==='templates')return json({templates:[{id:'json-passthrough',definition:template}]});
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Expected application/json'},415);
 let body;
 try{
  const reader=request.body?.getReader();if(!reader)return json({error:'Missing body'},400);
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return json({error:'Body too large'},413);}chunks.push(value);}
  body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }catch{return json({error:'Invalid JSON'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Invalid request'},400);
 const r=registry(),g=body.definition;
 const result=validateWorkflow(g,r);
 if(!result.valid)return json(result,400);
 if(action==='validate')return json(result);
 // Restrict preview to one input and one output to prevent exponential output growth.
 if(g.nodes.length!==2||g.edges.length!==1||g.nodes.filter(n=>n.type==='input').length!==1||g.nodes.filter(n=>n.type==='output').length!==1||g.nodes.find(n=>n.id===g.edges[0].source)?.type!=='input')return json({error:'Preview execution requires input followed by output'},400);
 try{return json(await executeWorkflow(g,r,{input:body.input??null,maxSteps:2,timeoutMs:1000,signal:request.signal}));}
 catch{return json({error:'Execution failed'},500);}
}
