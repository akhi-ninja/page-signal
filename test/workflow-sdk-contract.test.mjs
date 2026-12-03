import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,mkdir,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createWorkflowRegistry,validateWorkflow,executeWorkflow} from '../extensions/orchestrator/index.mjs';
test('public orchestrator entry point exposes working registry and executor',async()=>{
 const registry=createWorkflowRegistry().register('input',{execute:({input})=>input});
 const definition={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}}],edges:[]};
 assert.equal(validateWorkflow(definition,registry).valid,true);
 const result=await executeWorkflow(definition,registry,{input:42});
 assert.equal(result.status,'completed');assert.equal(result.outputs.start,42);
});
test('public workflow TypeScript declarations compile for an ESM consumer',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pagesignal-types-'));
 try{
  const entry='@pagesignal/orchestrator';
  await mkdir(join(dir,'node_modules','@pagesignal'),{recursive:true});
  await symlink(fileURLToPath(new URL('../extensions/orchestrator',import.meta.url)),join(dir,'node_modules','@pagesignal','orchestrator'),'junction');
  const source=join(dir,'consumer.mts');
  await writeFile(source,`import {createWorkflowRegistry,validateWorkflow,executeWorkflow,type WorkflowDefinition,type WorkflowEvent} from ${JSON.stringify(entry)};
const registry=createWorkflowRegistry().register('input',{execute:({input,signal})=>{signal.throwIfAborted();return input;}});
const definition:WorkflowDefinition={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}}],edges:[]};
validateWorkflow(definition,registry);
const result=await executeWorkflow(definition,registry,{input:42,onEvent:(event:WorkflowEvent)=>{void event.status;}});
const value:unknown=result.outputs.start;
void value;`);
  execFileSync(process.execPath,[fileURLToPath(new URL('../node_modules/typescript/bin/tsc',import.meta.url)),'--noEmit','--strict','--skipLibCheck','--module','NodeNext','--moduleResolution','NodeNext','--target','ES2022',source],{encoding:'utf8',stdio:'pipe'});
 }finally{await rm(dir,{recursive:true,force:true});}
});
