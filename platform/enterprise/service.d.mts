export interface ServiceRequest {method:string;path:string;headers?:Record<string,string|string[]|undefined>;body:string}
export interface ServiceResponse {status:number;body:unknown}
export function createEnterpriseHandler(options:{authorize:(input:{headers:ServiceRequest['headers'];scope:string})=>boolean|Promise<boolean>;maxBodyBytes?:number}):(request:ServiceRequest)=>Promise<ServiceResponse>;
