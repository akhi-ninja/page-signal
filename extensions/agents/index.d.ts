export interface AgentContext { input: unknown; outputs: Record<string,unknown>; signal: AbortSignal }
export interface Agent { name: string; execute(context: AgentContext): unknown | Promise<unknown> }
export interface Registry { register(agent: Agent): void; get(name:string): Agent | undefined; list(): string[] }
export function createAgentRegistry(): Registry;
export function createSupervisor(options:{registry:Registry;maxSteps?:number;timeoutMs?:number}): (request:{input:unknown;plan:string[];signal?:AbortSignal})=>Promise<Record<string,unknown>>;
export function createDocumentExtractionAdapter<T>(options:{extractPage:(page:{text:string;image:string},context:{signal:AbortSignal})=>Promise<T>;reserveModelCall:(context:{signal:AbortSignal})=>boolean|Promise<boolean>}):(page:{text:string;image:string})=>Promise<T>;
