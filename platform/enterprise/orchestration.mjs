import {evaluateRules} from './rules.mjs';
export function evaluateRuleSet(record,{id,version,condition}){
 if(typeof id!=='string'||!id.trim()||typeof version!=='string'||!version.trim())throw new TypeError('Ruleset identity required');
 let count=0;
 function visit(node,depth){
 if(!node||depth>32||++count>1000)throw new TypeError('Invalid or oversized condition');
 if(node.kind==='rule')return evaluateRules(record,[node.rule]).results[0].outcome;
 if(!['all','any'].includes(node.kind)||!Array.isArray(node.children)||!node.children.length)throw new TypeError('Invalid group');
 const values=node.children.map(n=>visit(n,depth+1));
 return node.kind==='all'?(values.includes('not_matched')?'not_matched':values.includes('unknown')?'unknown':'matched'):(values.includes('matched')?'matched':values.includes('unknown')?'unknown':'not_matched');
 }
 return {schemaVersion:'1.0',id,version,outcome:visit(condition,0),status:'needs_review'};
}
const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v;};
export function transitionWorkflow({instance,definition,event,actorId,eventId,occurredAt}){
 for(const v of [instance?.id,instance?.state,definition?.id,definition?.version,event,actorId,eventId])str(v,'workflow identifier');
 if(instance.definitionId!==definition.id||instance.definitionVersion!==definition.version||!Number.isSafeInteger(instance.revision)||instance.revision<0||instance.revision===Number.MAX_SAFE_INTEGER||!Array.isArray(definition.transitions))throw new TypeError('Invalid workflow version or revision');
 if(typeof occurredAt!=='string'||!Number.isFinite(Date.parse(occurredAt))||new Date(occurredAt).toISOString()!==occurredAt)throw new TypeError('Expected canonical UTC timestamp');
 const matches=definition.transitions.filter(t=>t.from===instance.state&&t.event===event);
 if(matches.length!==1)throw new Error('Missing or ambiguous transition');
 const to=str(matches[0].to,'destination');
 return {instance:{...instance,state:to,revision:instance.revision+1},audit:{schemaVersion:'1.0',id:eventId,instanceId:instance.id,definitionId:definition.id,definitionVersion:definition.version,actorId,event,from:instance.state,to,revision:instance.revision+1,occurredAt}};
}
