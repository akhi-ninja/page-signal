import type { BaseCheckpointSaver } from '@langchain/langgraph';
export interface Page { image: string; text: string; [key: string]: unknown }
export interface Field { label: string; section: string|null; value: string|null; evidence: string|null; state: 'filled'|'blank'|'illegible'|'checked'|'unchecked' }
export interface PageResult { document_type: string; classification_status: 'identified'|'needs_review'|'unidentified'; fields: Field[]; tables: {columns:string[];rows:(string|null)[][]}[]; review_notes: string[]; [key:string]:unknown }
export interface WorkflowConfig { configurable?: {thread_id:string}; recursionLimit?:number; signal?:AbortSignal }
export interface WorkflowState { schemaVersion:number; attempts:number; result:PageResult|null; issues:string[]; status:'processing'|'needs_review'|'completed'|'rejected'; recheckSkipped:boolean; recheckIssues:string[]; __interrupt__?:unknown[] }
export function inspectResult(result:unknown,sourceText?:string|null):string[];
export function workflowConfig(input:{tenantId:string;documentId:string}):WorkflowConfig;
export function createPageWorkflow(options:{page:Page;extractPage:(page:Page)=>Promise<PageResult>;checkpointer?:BaseCheckpointSaver;requireApproval?:boolean;maxCalls?:1|2;reserveAdditional?:()=>Promise<boolean>;prepareRecheck?:(result:PageResult,page:Page)=>Promise<{page:Page;mode?:string;target?:unknown}|null>}):{start(config?:WorkflowConfig):Promise<WorkflowState>;resume(decision:{approved:boolean;result?:PageResult},config:WorkflowConfig):Promise<WorkflowState>;graph:unknown};

export interface AgentWorkflowState {classification:{kind:string;status:string};fields:Field[];tables:unknown[];layout:unknown[];handwriting:unknown[];issues:string[];status:'processing'|'needs_review'|'completed'|'review_acknowledged'|'rejected';__interrupt__?:unknown[]}
export type AgentStage<T=unknown>=(page:Page,context:{signal?:AbortSignal})=>Promise<T[]>;
export function createAgentWorkflow(options:{page:Page;classify:(text:string)=>{kind:string;status:string};extractFields:AgentStage<Field>;extractTables?:AgentStage;inspectLayout?:AgentStage;extractHandwriting?:AgentStage;validate:(result:{fields:Field[];tables:unknown[]},text:string)=>{issues:string[]};checkpointer?:BaseCheckpointSaver;requireApproval?:boolean;enableTables?:boolean;enableLayout?:boolean;enableHandwriting?:boolean}):{graph:unknown;start(config?:WorkflowConfig):Promise<AgentWorkflowState>;resume(decision:{approved:boolean},config:WorkflowConfig):Promise<AgentWorkflowState>};

export interface AgentDocumentPage extends Page {pageNumber:number;documentId?:string}
export interface AgentDocumentResult {document_type:string;fields:Field[];tables:unknown[]}
export function createDocumentAgentWorkflow<B,S extends {status:string}>(options:{
 pages:AgentDocumentPage[];agents:{fields:AgentStage<Field>;tables?:AgentStage;layout?:AgentStage;handwriting?:AgentStage};
 router:{snapshot:()=>B};classify:(text:string)=>{kind:string;status:string};
 validate:(result:{fields:Field[];tables:unknown[]},text:string)=>{issues:string[]};
 reconcile:(pages:Array<{pageNumber:number;documentId?:string;text:string;result:AgentDocumentResult}>)=>S;
 recheck?:(request:{page:Page;result:AgentDocumentResult;fieldIndex:number;signal?:AbortSignal})=>Promise<{status:string;result?:AgentDocumentResult;proposal?:Field}>;
 maxRechecks?:number;enableVisual?:boolean;
}):{start(config?:WorkflowConfig):Promise<{pages:Array<{pageNumber:number;documentId?:string;result:AgentDocumentResult;issues:string[];proposals:Array<{fieldIndex:number;proposal:Field}>;layout:unknown[];handwriting:unknown[]}>;summary:S;issues:Array<{pageNumber:number;code:string}>;status:'completed'|'needs_review';budget:B}>};

export interface WorkflowDefinition {schemaVersion:1;nodes:Array<{id:string;type:string;config:Record<string,unknown>}>;edges:Array<{source:string;target:string}>}
export interface WorkflowIssue {code:string;path:string}
export interface WorkflowEvent {nodeId:string;status:'started'|'completed'|'failed'|'cancelled'|'timed_out'}
export interface WorkflowHandler {validate?:(config:Record<string,unknown>)=>unknown[];execute:(context:{input:unknown;inputs:Record<string,unknown>;config:Record<string,unknown>;signal:AbortSignal})=>unknown|Promise<unknown>}
export interface WorkflowRegistry {register(type:string,handler:WorkflowHandler):WorkflowRegistry;get(type:string):Readonly<Required<WorkflowHandler>>|undefined;list():string[]}
export function createWorkflowRegistry():WorkflowRegistry;
export function validateWorkflow(definition:unknown,registry:WorkflowRegistry):{valid:boolean;issues:WorkflowIssue[];order:string[]};
export function executeWorkflow(definition:WorkflowDefinition,registry:WorkflowRegistry,options?:{input?:unknown;signal?:AbortSignal;timeoutMs?:number;maxSteps?:number;onEvent?:(event:WorkflowEvent)=>void}):Promise<{status:'invalid'|'completed'|'failed'|'cancelled'|'timed_out';issues?:WorkflowIssue[];failedNode?:string;events:WorkflowEvent[];outputs:Record<string,unknown>}>;
