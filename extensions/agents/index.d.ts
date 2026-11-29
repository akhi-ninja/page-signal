export interface AgentContext { input: unknown; outputs: Record<string,unknown>; signal: AbortSignal }
export interface Agent { name: string; execute(context: AgentContext): unknown | Promise<unknown> }
export interface Registry { register(agent: Agent): void; get(name:string): Agent | undefined; list(): string[] }
export function createAgentRegistry(): Registry;
export function createSupervisor(options:{registry:Registry;maxSteps?:number;timeoutMs?:number}): (request:{input:unknown;plan:string[];signal?:AbortSignal})=>Promise<Record<string,unknown>>;
export function createDocumentExtractionAdapter<T>(options:{extractPage:(page:{text:string;image:string},context:{signal:AbortSignal})=>Promise<T>;reserveModelCall:(context:{signal:AbortSignal})=>boolean|Promise<boolean>}):(page:{text:string;image:string})=>Promise<T>;

export type DocumentKind = 'invoice'|'purchase-order'|'bank-statement'|'loss-run'|'acord'|'unknown';
export interface ClassificationHint {kind:DocumentKind;status:'hint'|'needs_review'}
export function classifyDocument(text:string):ClassificationHint;
export type RoutedExtractor<T> = (page:{text:string;image:string},context:{signal:AbortSignal;classification:ClassificationHint})=>Promise<T>;
export function createRoutedExtractionAdapter<T>(options:{extractPage:RoutedExtractor<T>;specialists?:Partial<Record<Exclude<DocumentKind,'unknown'>,RoutedExtractor<T>>>;reserveModelCall:(context:{signal:AbortSignal})=>boolean|Promise<boolean>;timeoutMs?:number}):(page:{text:string;image:string},context?:{signal?:AbortSignal})=>Promise<T>;

export interface ExtractedField {label:string;section:string|null;value:string|null;evidence:string|null;state:'filled'|'blank'|'illegible'|'checked'|'unchecked'}
export interface ExtractedTable {columns:string[];rows:(string|null)[][];rowEvidence:(string|null)[]}
export function createExtractionSpecialists(options:{invoke:(request:{kind:'fields'|'tables';instructions:string;page:{text:string;image:string};signal?:AbortSignal})=>Promise<unknown>;reserveModelCall:(request:{kind:'fields'|'tables';signal?:AbortSignal})=>boolean|Promise<boolean>}):{fields(page:{text:string;image:string},context?:{signal?:AbortSignal}):Promise<ExtractedField[]>;tables(page:{text:string;image:string},context?:{signal?:AbortSignal}):Promise<ExtractedTable[]>};

export type RegionBox = [number,number,number,number];
export interface LayoutRegion {kind:'heading'|'paragraph'|'table'|'form'|'handwriting'|'other';box:RegionBox;text:string|null}
export interface HandwritingRegion {status:'readable'|'illegible';box:RegionBox;text:string|null}
export function createVisualAgents(options:{invoke:(request:{kind:'layout'|'handwriting';instructions:string;page:{text:string;image:string};signal:AbortSignal})=>Promise<unknown>;reserveModelCall:(request:{kind:'layout'|'handwriting';signal:AbortSignal})=>boolean|Promise<boolean>;timeoutMs?:number}):{layout(page:{text:string;image:string},context?:{signal?:AbortSignal}):Promise<LayoutRegion[]>;handwriting(page:{text:string;image:string},context?:{signal?:AbortSignal}):Promise<HandwritingRegion[]>};
export function verifyFieldEvidence(fields:ExtractedField[],sourceText:string):{index:number;status:'literal_match'|'needs_review'}[];
export function validateDocumentOutput(result:unknown,sourceText:string):{status:'checks_passed'|'needs_review';issues:string[]};

export interface DocumentPage {
  pageNumber:number;
  /** Caller-assigned document boundary ID; cross-page merging is disabled without one. */
  documentId?:string;
  text:string;
  result:{document_type?:string;fields:ExtractedField[];tables:ExtractedTable[]};
}
export interface ReconciledField {
  documentId:string;
  documentType:string;
  section:string|null;
  label:string;
  value:string|null;
  status:'literal_match'|'conflict'|'needs_review';
  sources:Array<{pageNumber:number;fieldIndex:number;value:string|null;state:ExtractedField['state'];evidence:string|null;evidenceStatus:'literal_match'|'needs_review'}>;
}
export interface ReconciledTable {
  documentId:string;documentType:string;pageNumber:number;tableIndex:number;
  status:'literal_match'|'needs_review';columns:string[];rows:(string|null)[][];rowEvidence:(string|null)[];
}
export interface ReconciliationIssue {code:string;pageNumber?:number;fieldIndex?:number;tableIndex?:number;documentId?:string;label?:string;section?:string|null;pageNumbers?:number[];details?:string[]}
export function reconcileDocumentPages(pages:DocumentPage[],options?:{maxPages?:number}):{
  status:'checks_passed'|'needs_review';fields:ReconciledField[];tables:ReconciledTable[];issues:ReconciliationIssue[];
};
export interface TargetedRecheckRequest {page:{text:string;image:string};result:{fields:ExtractedField[];tables:ExtractedTable[];[key:string]:unknown};fieldIndex:number;signal?:AbortSignal}
export type TargetedRecheckResponse={
 status:'skipped'|'rejected'|'evidence_repaired'|'proposal_requires_review';
 attempts:0|1;reason?:string;result:TargetedRecheckRequest['result'];proposal?:ExtractedField;fieldIndex?:number;
};
export function createTargetedRecheckAgent(options:{
 invoke:(request:{kind:'targeted-recheck';instructions:string;page:{text:string;image:string};target:ExtractedField;signal:AbortSignal})=>Promise<unknown>;
 reserveModelCall:(request:{kind:'targeted-recheck';signal:AbortSignal})=>boolean|Promise<boolean>;
 timeoutMs?:number;
}):(request:TargetedRecheckRequest)=>Promise<TargetedRecheckResponse>;

export type ModelAgentKind='fields'|'tables'|'layout'|'handwriting'|'targeted-recheck';
export interface ModelRequest {kind:ModelAgentKind;instructions:string;page:{text:string;image:string};target?:ExtractedField;signal?:AbortSignal}
export interface ModelEvent {kind:ModelAgentKind;modelId:string;status:'completed'|'failed';durationMs:number;estimatedMicros:number}
export function createModelRouter(options:{
 models:Array<{id:string;kinds:ModelAgentKind[];estimatedMicros:number;invoke:(request:ModelRequest)=>Promise<unknown>}>;
 routes:Partial<Record<ModelAgentKind,string[]>>;
 maxCalls?:number;maxEstimatedMicros?:number;timeoutMs?:number;
 reserve:(request:{kind:ModelAgentKind;modelId:string;estimatedMicros:number;signal:AbortSignal})=>boolean|Promise<boolean>;
 onEvent?:(event:ModelEvent)=>void|Promise<void>;
}):{invoke(request:ModelRequest):Promise<unknown>;snapshot():{calls:number;estimatedMicros:number;maxCalls:number;maxEstimatedMicros:number}};
