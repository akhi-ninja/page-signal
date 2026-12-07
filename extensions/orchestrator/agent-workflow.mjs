import {Annotation,StateGraph,START,END,interrupt,Command} from '@langchain/langgraph';
const State=Annotation.Root({classification:Annotation(),fields:Annotation(),tables:Annotation(),layout:Annotation(),handwriting:Annotation(),issues:Annotation(),status:Annotation()});
// Inject trusted agents to keep the orchestrator package independently installable.
export function createAgentWorkflow({page,classify,extractFields,extractTables,inspectLayout,extractHandwriting,validate,checkpointer,requireApproval=false,enableTables=false,enableLayout=false,enableHandwriting=false}){
 if([process.env.LANGCHAIN_TRACING_V2,process.env.LANGSMITH_TRACING].some(v=>/^(true|1)$/i.test(v||''))&&process.env.PAGESIGNAL_ALLOW_EXTERNAL_TRACING!=='true')throw new Error('External tracing requires explicit document workflow consent.');
 if(typeof page?.text!=='string'||page.text.length>20000||typeof page.image!=='string'||page.image.length>3800000||!/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(page.image))throw new Error('Invalid rendered page');
 if([classify,extractFields,validate].some(fn=>typeof fn!=='function')||requireApproval&&!checkpointer||enableTables&&typeof extractTables!=='function'||enableLayout&&typeof inspectLayout!=='function'||enableHandwriting&&typeof extractHandwriting!=='function')throw new Error('Missing workflow adapters');
 const source=Object.freeze({text:page.text,image:page.image});
 const stage=async(fn,config)=>{
  config.signal?.throwIfAborted();
  try{
   const value=await fn(source,{signal:config.signal});
   config.signal?.throwIfAborted();
   if(!Array.isArray(value))throw new Error('Invalid stage result');
   return {value,failed:false};
  }catch(error){
   if(config.signal?.aborted||error?.name==='AbortError')throw error;
   return {value:[],failed:true};
  }
 };
 const graph=new StateGraph(State)
 .addNode('classify',()=>({classification:classify(source.text)}))
 .addNode('extract',async(state,config)=>{
  const tasks=[['fields',extractFields]];
  if(enableTables)tasks.push(['tables',extractTables]);
  if(enableLayout)tasks.push(['layout',inspectLayout]);
  if(enableHandwriting)tasks.push(['handwriting',extractHandwriting]);
  const results=await Promise.all(tasks.map(async([name,fn])=>[name,await stage(fn,config)]));
  const update={issues:[]};
  for(const [name,result] of results){update[name]=result.value;if(result.failed)update.issues.push(name+'_failed');}
  return update;
 })
 .addNode('validate',state=>{
  const result=validate({fields:state.fields,tables:state.tables},source.text);
  return {issues:[...state.issues,...result.issues,...(state.classification?.status==='hint'?[]:['classification_needs_review']),...(!state.fields.length&&!state.tables.length?['empty_extraction']:[])]};
 })
 .addNode('review',state=>{
  if(!requireApproval)return {status:state.issues.length?'needs_review':'completed'};
  const decision=interrupt({kind:'agent_document_review',schemaVersion:1,issues:state.issues,fields:state.fields,tables:state.tables,layout:state.layout,handwriting:state.handwriting});
  if(typeof decision?.approved!=='boolean')throw new Error('Invalid review decision');
  // Approval acknowledges issues; it does not rewrite or certify extraction.
  return {status:decision.approved?'review_acknowledged':'rejected'};
 })
 .addEdge(START,'classify').addEdge('classify','extract').addEdge('extract','validate').addEdge('validate','review').addEdge('review',END).compile({checkpointer});
 return {graph,start:config=>graph.invoke({fields:[],tables:[],layout:[],handwriting:[],issues:[],status:'processing'},config),resume:(decision,config)=>graph.invoke(new Command({resume:decision}),config)};
}
