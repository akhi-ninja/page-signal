import {createBenchmarkAgentProvider} from '../benchmark/agent-provider.mjs';
import {createModelRouter,createExtractionSpecialists,classifyDocument,validateDocumentOutput} from '../extensions/agents/index.mjs';
import {createAgentWorkflow} from '../extensions/orchestrator/index.mjs';
import {providerMeter} from '../benchmark/provider-metrics.mjs';
export async function liveAgentExtraction(page,env,{reserveAdditional,signal,fetchImpl=globalThis.fetch}={}){
 if(env.PAGESIGNAL_LIVE_AGENTS!=='true')throw Object.assign(new Error('Live agents disabled'),{status:503});
 if(typeof reserveAdditional!=='function')throw new Error('Quota adapter required');
 const model=env.OPENAI_DOCUMENT_MODEL||'gpt-4.1-mini';
 const meter=providerMeter(fetchImpl,{model,maxCostUsd:2});
 const invoke=createBenchmarkAgentProvider({apiKey:env.OPENAI_API_KEY,model,fetchImpl:meter.fetch});
 let first=true;const events=[];
 const router=createModelRouter({models:[{id:model,kinds:['fields','tables'],estimatedMicros:441431,invoke}],routes:{fields:[model],tables:[model]},maxCalls:2,maxEstimatedMicros:882862,reserve:async()=>{if(first){first=false;return true;}return reserveAdditional();},onEvent:e=>events.push(e)});
 const agents=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 const hint=classifyDocument(page.text);
 const start=performance.now();
 const state=await createAgentWorkflow({page,classify:classifyDocument,validate:validateDocumentOutput,extractFields:agents.fields,extractTables:agents.tables,enableTables:['invoice','purchase-order','bank-statement','loss-run'].includes(hint.kind)||/\b(?:quantity|subtotal|balance|amount)\b/i.test(page.text)}).start({signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(100000)]),recursionLimit:16});
 if(state.issues.includes('fields_failed'))throw Object.assign(new Error('Field extraction failed'),{status:502});
 return {engine:'agents',classification:hint,fields:state.fields,tables:state.tables,issues:state.issues,status:state.status,events,usage:meter.summary(),durationMs:Math.round(performance.now()-start)};
}
