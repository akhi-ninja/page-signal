import {readRetailTransaction} from './edi-x12.mjs';
import {createIntegrationEvent} from './events.mjs';
const routes=new Map([['/v1/edi/inspect',{scope:'edi:inspect',run:b=>readRetailTransaction(b.text)}],['/v1/events/validate',{scope:'events:validate',run:createIntegrationEvent}]]);
const response=(status,body)=>({status,body});
export function createEnterpriseHandler({authorize,maxBodyBytes=65536}={}){
 if(typeof authorize!=='function'||!Number.isSafeInteger(maxBodyBytes)||maxBodyBytes<1||maxBodyBytes>5000000)throw new TypeError('Authorization and valid body limit required');
 return async function handle({method,path,headers,body}){
 const route=routes.get(path);if(!route)return response(404,{error:'not_found'});
 if(method!=='POST')return response(405,{error:'method_not_allowed'});
 try{if(await authorize({headers,scope:route.scope})!==true)return response(403,{error:'forbidden'});}catch{return response(403,{error:'forbidden'});}
 if(typeof body!=='string')return response(400,{error:'invalid_body'});
 if(Buffer.byteLength(body,'utf8')>maxBodyBytes)return response(413,{error:'body_too_large'});
 try{const input=JSON.parse(body);if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError();return response(200,route.run(input));}catch{return response(400,{error:'invalid_input'});}
 };
}
