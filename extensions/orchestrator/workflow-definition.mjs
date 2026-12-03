// Versioned, provider-independent workflow definitions. No executable code in JSON.
const idPattern=/^[a-z][a-z0-9_-]{0,63}$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
export function createWorkflowRegistry(){
 const types=new Map();
 return Object.freeze({
  register(type,{validate=()=>[],execute}={}){
   if(typeof type!=='string'||!idPattern.test(type)||types.has(type)||typeof validate!=='function'||typeof execute!=='function') throw new TypeError('invalid_node_registration');
   types.set(type,Object.freeze({validate,execute}));return this;
  },
  get:type=>types.get(type),
  list:()=>[...types.keys()]
 });
}
export function validateWorkflow(definition,registry){
 const issues=[];
 const fail=(code,path)=>issues.push({code,path});
 if(!object(definition)||definition.schemaVersion!==1||!Array.isArray(definition.nodes)||!Array.isArray(definition.edges)) return {valid:false,issues:[{code:'invalid_definition',path:''}],order:[]};
 if(definition.nodes.length<1||definition.nodes.length>100||definition.edges.length>500) return {valid:false,issues:[{code:'graph_limit',path:''}],order:[]};
 const nodes=new Map(),incoming=new Map(),outgoing=new Map();
 for(const [i,n] of definition.nodes.entries()){
  const path='nodes.'+i;
  if(!object(n)||typeof n.id!=='string'||!idPattern.test(n.id)||nodes.has(n.id)){fail('invalid_node_id',path);continue;}
  nodes.set(n.id,n);incoming.set(n.id,0);outgoing.set(n.id,[]);
  const handler=registry.get(n.type);
  if(!handler)fail('unknown_node_type',path);
  if(!object(n.config))fail('invalid_config',path);
  else if(handler){
   try{const errors=handler.validate(n.config);if(!Array.isArray(errors)||errors.length)fail('invalid_node_config',path);}catch{fail('invalid_node_config',path);}
  }
 }
 const seen=new Set();
 for(const [i,e] of definition.edges.entries()){
  const path='edges.'+i;
  if(!object(e)||!nodes.has(e.source)||!nodes.has(e.target)||e.source===e.target){fail('invalid_edge',path);continue;}
  const key=e.source+':'+e.target;
  if(seen.has(key)){fail('duplicate_edge',path);continue;}
  seen.add(key);outgoing.get(e.source).push(e.target);incoming.set(e.target,incoming.get(e.target)+1);
 }
 const queue=[...nodes.keys()].filter(id=>incoming.get(id)===0),order=[];
 if(queue.length!==1)fail('single_entry_required','nodes');
 for(let i=0;i<queue.length;i++){
  const id=queue[i];order.push(id);
  for(const target of outgoing.get(id)){incoming.set(target,incoming.get(target)-1);if(incoming.get(target)===0)queue.push(target);}
 }
 if(order.length!==nodes.size)fail('cycle_detected','edges');
 return {valid:issues.length===0,issues,order:issues.length?[]:order};
}
