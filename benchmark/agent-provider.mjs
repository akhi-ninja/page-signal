const nullable={type:['string','null']},string={type:'string'};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const array=items=>({type:'array',items});
const field=object({label:string,section:nullable,value:nullable,evidence:nullable,state:{type:'string',enum:['filled','blank','illegible','checked','unchecked']}});
const table=object({columns:array(string),rows:array(array(nullable)),rowEvidence:array(nullable)});
const schemas={fields:object({items:array(field)}),tables:object({items:array(table)}),'targeted-recheck':object({item:field})};
export function createBenchmarkAgentProvider({apiKey,model,fetchImpl=globalThis.fetch}){
 if(!apiKey||!model||typeof fetchImpl!=='function')throw new Error('Provider configuration required');
 return async ({kind,instructions,page,target,signal})=>{
  if(!Object.hasOwn(schemas,kind))throw new Error('Unsupported benchmark specialist');
  const response=await fetchImpl('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(45000)]),body:JSON.stringify({model,store:false,instructions,input:[{role:'user',content:[{type:'input_text',text:JSON.stringify({transcript:page.text,target:target??null})},{type:'input_image',image_url:page.image,detail:'high'}]}],max_output_tokens:14000,text:{format:{type:'json_schema',name:'benchmark_specialist',strict:true,schema:schemas[kind]}}})});
  if(!response.ok)throw Object.assign(new Error('Specialist provider rejected request'),{status:response.status});
  const body=await response.json(),content=body.output?.flatMap(m=>m.content??[]).find(c=>c.type==='output_text');
  if(body.status!=='completed'||typeof content?.text!=='string'||content.text.length>2000000)throw new Error('Incomplete specialist response');
  const result=JSON.parse(content.text);
  return kind==='targeted-recheck'?result.item:result.items;
 };
}
