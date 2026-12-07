export interface EDIOptions { segment?: string; element?: string; maxSegments?: number }
export interface Segment { index: number; tag: string; elements: string[] }
export function readX12Transaction(text: string, options?: EDIOptions): {type:string;control:string;segments:Segment[]};
export function readRetailTransaction(text:string, options?:EDIOptions): {schemaVersion:'1.0';transactionType:string;control:string;reference:string;status:'needs_review'};
