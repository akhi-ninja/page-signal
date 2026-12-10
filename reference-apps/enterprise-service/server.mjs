import {readFileSync} from 'node:fs';
import {serveDocs} from './docs.mjs';
import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {createEnterpriseHandler} from '../../platform/enterprise/service.mjs';
import {evaluateAppetite} from '../../extensions/insurance/appetite.mjs';
import {createClaimDraft,createPriorAuthorizationDraft} from '../../extensions/healthcare/claims.mjs';
import {allocateLandedCost,proposeWarehouseTransfer} from '../../extensions/retail/logistics.mjs';
const routes=new Map([
 ['/v1/insurance/appetite/evaluate',['insurance:appetite',b=>evaluateAppetite(b.risk,b.profile)]],
 ['/v1/healthcare/claims/draft',['healthcare:claims',createClaimDraft]],
 ['/v1/healthcare/authorizations/draft',['healthcare:authorizations',createPriorAuthorizationDraft]],
 ['/v1/retail/landed-cost',['retail:cost',allocateLandedCost]],
 ['/v1/retail/inventory/transfer',['retail:transfer',proposeWarehouseTransfer]]
]);
export function createReferenceServer({authorize,maxBodyBytes=65536,enableDocs=false,insuranceWorkflow=null,outboxOperations=null}={}){
 const shared=createEnterpriseHandler({authorize,maxBodyBytes});
 return createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
 const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(body));};
 try{
 if(insuranceWorkflow&&outboxOperations&&req.method==='GET'&&['/operations','/operations.js'].includes(req.url)){const js=req.url.endsWith('.js');res.writeHead(200,{'content-type':js?'text/javascript; charset=utf-8':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(readFileSync(new URL(js?'./operations.js':'./operations.html',import.meta.url)));return;}
 if(enableDocs&&serveDocs(req,res))return;
 if(req.method!=='POST'){req.resume();return send(405,{error:'method_not_allowed'});}
 if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type']??'')){req.resume();return send(415,{error:'unsupported_media_type'});}
 const workflow=req.url==='/v1/insurance/workflow'&&insuranceWorkflow;
 const outbox=req.url==='/v1/insurance/outbox'&&outboxOperations;
 const route=outbox?['insurance:outbox']:workflow?['insurance:workflow']:routes.get(req.url);
 if(route){let allowed=false;try{allowed=await authorize({headers:req.headers,scope:route[0]})===true;}catch{}if(!allowed){req.resume();return send(403,{error:'forbidden'});}}
 const chunks=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>maxBodyBytes){send(413,{error:'body_too_large'});return;}chunks.push(chunk);}
 const body=Buffer.concat(chunks).toString('utf8');
 if(outbox){let input;try{input=JSON.parse(body)}catch{return send(400,{error:'invalid_input'})}if(['dispatch','replay'].includes(input?.operation)){let allowed=false;try{allowed=await authorize({headers:req.headers,scope:'insurance:outbox:operate'})===true}catch{}if(!allowed)return send(403,{error:'forbidden'});}
 const result=await outboxOperations(input);return send(result.status,result.body);}
 if(workflow){let input;try{input=JSON.parse(body)}catch{return send(400,{error:'invalid_input'})}const result=await insuranceWorkflow(input);return send(result.status,result.body);}
 if(!route){const result=await shared({method:req.method,path:req.url,headers:req.headers,body});return send(result.status,result.body);}
 try{const input=JSON.parse(body);if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError();return send(200,route[1](input));}catch{return send(400,{error:'invalid_input'});}
 }catch{if(!res.headersSent)send(400,{error:'invalid_request'});else res.destroy();}
 });
}
export function tokenAuthorizer(token,scopes){
 if(typeof token!=='string'||Buffer.byteLength(token)<32||!Array.isArray(scopes)||scopes.some(s=>typeof s!=='string'||!s.trim()))throw new TypeError('Explicit token and scopes required');
 const expected=Buffer.from('Bearer '+token),allowed=new Set(scopes);
 return ({headers,scope})=>{const actual=Buffer.from(typeof headers?.authorization==='string'?headers.authorization:'');return allowed.has(scope)&&actual.length===expected.length&&timingSafeEqual(actual,expected);};
}
