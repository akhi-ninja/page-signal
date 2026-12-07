import {createDocumentAgentWorkflow} from '../extensions/orchestrator/index.mjs';
import {classifyDocument,validateDocumentOutput,reconcileDocumentPages,createModelRouter,createExtractionSpecialists,createTargetedRecheckAgent} from '../extensions/agents/index.mjs';
export async function runAgentDemo(scenario){
 if(!['invoice','repair','conflict'].includes(scenario))throw new Error('Unknown scenario');
 const page=(pageNumber,value)=>({pageNumber,documentId:'demo',text:'INVOICE\nTotal: '+value,image:'data:image/jpeg;base64,YQ=='});
 const pages=scenario==='conflict'?[page(1,'45.00'),page(2,'50.00')]:[page(1,'45.00')];
 const events=[];
 const router=createModelRouter({models:[{id:'synthetic',kinds:['fields','tables','targeted-recheck'],estimatedMicros:0,invoke:async({kind,page})=>{
  const value=page.text.split('Total: ')[1];
  const field={label:'Total',section:null,value,state:'filled',evidence:scenario==='repair'&&kind==='fields'?'unsupported': 'Total: '+value};
  return kind==='tables'?[]:kind==='fields'?[field]:field;
 }}],routes:{fields:['synthetic'],tables:['synthetic'],'targeted-recheck':['synthetic']},maxCalls:6,maxEstimatedMicros:0,reserve:()=>true,onEvent:e=>events.push(e)});
 const agents=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 const recheck=createTargetedRecheckAgent({invoke:router.invoke,reserveModelCall:()=>true});
 const start=performance.now();
 const result=await createDocumentAgentWorkflow({pages,agents,router,classify:classifyDocument,validate:validateDocumentOutput,reconcile:reconcileDocumentPages,recheck}).start();
 return {mode:'synthetic',provider:'deterministic mock',paidCalls:0,durationMs:Math.round(performance.now()-start),events,result};
}
export async function handler(request){
 if(request.method!=='GET')return Response.json({error:'Use GET'},{status:405});
 const scenario=new URL(request.url).searchParams.get('scenario')||'invoice';
 if(!['invoice','repair','conflict'].includes(scenario))return Response.json({error:'Unknown scenario'},{status:400});
 try{return Response.json(await runAgentDemo(scenario),{headers:{'Cache-Control':'no-store'}});}
 catch{return Response.json({error:'Demo execution failed'},{status:500});}
}

export default {fetch:handler};
