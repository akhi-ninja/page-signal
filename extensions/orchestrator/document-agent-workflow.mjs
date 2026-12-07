import {Annotation,StateGraph,START,END} from '@langchain/langgraph';
import {createAgentWorkflow} from './agent-workflow.mjs';
const State=Annotation.Root({pages:Annotation(),summary:Annotation(),status:Annotation(),issues:Annotation()});
export function createDocumentAgentWorkflow({pages,agents,router,reconcile,classify,validate,recheck,maxRechecks=2,enableVisual=false}){
 if(!Array.isArray(pages)||!pages.length||pages.length>32||!Number.isInteger(maxRechecks)||maxRechecks<0||maxRechecks>8||[reconcile,classify,validate,agents?.fields,router?.snapshot].some(f=>typeof f!=='function'))throw new Error('Invalid document workflow configuration');
 const seen=new Set();
 const source=pages.map(p=>{
  if(!Number.isSafeInteger(p?.pageNumber)||p.pageNumber<1||seen.has(p.pageNumber)||typeof p.text!=='string'||p.text.length>20000||typeof p.image!=='string'||p.image.length>3800000||!/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(p.image))throw new Error('Invalid document page');
  seen.add(p.pageNumber);
  return {pageNumber:p.pageNumber,documentId:p.documentId,text:p.text,image:p.image};
 }).sort((a,b)=>a.pageNumber-b.pageNumber);
 if([process.env.LANGCHAIN_TRACING_V2,process.env.LANGSMITH_TRACING].some(v=>/^(true|1)$/i.test(v||''))&&process.env.PAGESIGNAL_ALLOW_EXTERNAL_TRACING!=='true')throw new Error('External tracing requires explicit document workflow consent.');
 let started=false;
 const graph=new StateGraph(State)
 .addNode('extract_pages',async(_,config)=>{
  const outputs=[];let remaining=maxRechecks;
  for(const p of source){
   config.signal?.throwIfAborted();
   const hint=classify(p.text);
   const tableHint=['invoice','purchase-order','bank-statement','loss-run'].includes(hint.kind)||/\b(?:quantity|subtotal|balance|amount)\b/i.test(p.text);
   const visualHint=!p.text.trim()||hint.kind==='unknown';
   const workflow=createAgentWorkflow({page:p,classify,validate,extractFields:agents.fields,extractTables:agents.tables,inspectLayout:agents.layout,extractHandwriting:agents.handwriting,enableTables:tableHint&&typeof agents.tables==='function',enableLayout:enableVisual&&visualHint&&typeof agents.layout==='function',enableHandwriting:enableVisual&&visualHint&&typeof agents.handwriting==='function'});
   const state=await workflow.start({signal:config.signal,recursionLimit:16});
   let result={document_type:hint.kind,fields:state.fields,tables:state.tables};
   const issues=[...state.issues],proposals=[],attempted=new Set();
   if(tableHint&&typeof agents.tables!=='function')issues.push('table_specialist_unavailable');
   if(typeof recheck==='function'){
    for(const issue of state.issues){
     if(!remaining)break;
     const match=/^(?:unverified_field|unresolved_field):(\d+)$/.exec(issue);
     if(!match)continue;
     const index=Number(match[1]);
     if(attempted.has(index))continue;
     attempted.add(index);
     remaining--;
     try{
      const response=await recheck({page:p,result,fieldIndex:index,signal:config.signal});
      config.signal?.throwIfAborted();
      if(response.status==='evidence_repaired'){
       const before=result.fields[index],after=response.result?.fields?.[index];
       if(before&&after&&before.value===after.value&&before.label===after.label&&before.section===after.section&&before.state===after.state&&typeof after.evidence==='string'&&after.evidence.trim()&&p.text.includes(after.evidence)&&typeof before.value==='string'&&before.value.trim()&&after.evidence.includes(before.value)){
        result={...result,fields:result.fields.map((f,i)=>i===index?{...f,evidence:after.evidence}:f)};
       }else issues.push('invalid_recheck_repair');
      }else if(response.status==='proposal_requires_review'){
       const f=response.proposal;
       if(f&&f.label===result.fields[index]?.label&&f.section===result.fields[index]?.section&&f.state==='filled'&&typeof f.value==='string'&&f.value.trim()&&f.value.length<=20000&&typeof f.evidence==='string'&&f.evidence.trim()&&p.text.includes(f.evidence)&&f.evidence.includes(f.value))proposals.push({fieldIndex:index,proposal:{label:f.label,section:f.section,state:f.state,value:f.value,evidence:f.evidence}});
       else issues.push('invalid_recheck_proposal');
      }
     }catch(error){if(config.signal?.aborted||error?.name==='AbortError')throw error;issues.push('recheck_failed');}
    }
   }
   outputs.push({pageNumber:p.pageNumber,documentId:p.documentId,result,issues:[...new Set([...issues.filter(code=>!/^(?:unverified_field|unresolved_field):\d+$/.test(code)),...validate(result,p.text).issues])],proposals,layout:state.layout,handwriting:state.handwriting});
  }
  return {pages:outputs};
 })
 .addNode('reconcile',state=>{
  const summary=reconcile(state.pages.map((p,i)=>({pageNumber:p.pageNumber,documentId:p.documentId,text:source[i].text,result:p.result})));
  const issues=state.pages.flatMap(p=>p.issues.map(code=>({pageNumber:p.pageNumber,code})));
  return {summary,issues,status:issues.length||summary.status==='needs_review'||state.pages.some(p=>p.proposals.length)?'needs_review':'completed'};
 })
 .addEdge(START,'extract_pages').addEdge('extract_pages','reconcile').addEdge('reconcile',END).compile();
 return {async start(config){if(started)throw new Error('Document workflow is single use');started=true;const state=await graph.invoke({pages:[],issues:[],status:'processing'},config);return {...state,budget:router.snapshot()};}};
}
