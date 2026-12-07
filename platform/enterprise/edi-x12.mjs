import {parseEDI} from './edi.mjs';
export function readX12Transaction(text,options){
 const segments=parseEDI(text,options);
 const first=segments[0],last=segments.at(-1);
 if(first.tag!=='ST'||last.tag!=='SE'||segments.length<2||segments.slice(1,-1).some(s=>['ST','SE','ISA','IEA','GS','GE'].includes(s.tag)))throw new TypeError('Expected one bare transaction');
 const [type,control]=first.elements;
 if(!/^\d{3}$/.test(type)||!control||last.elements[1]!==control||!/^\d+$/.test(last.elements[0])||Number(last.elements[0])!==segments.length)throw new TypeError('Invalid transaction control or count');
 return {type,control,segments};
}
export function readRetailTransaction(text,options){
 const tx=readX12Transaction(text,options);
 const config={'850':['BEG',2],'810':['BIG',1],'856':['BSN',1]};
 if(!Object.hasOwn(config,tx.type))throw new TypeError('Unsupported retail transaction');
 const [tag,index]=config[tx.type],headers=tx.segments.filter(s=>s.tag===tag);
 if(headers.length!==1||!headers[0].elements[index]?.trim())throw new TypeError('Missing or ambiguous transaction identifier');
 return {schemaVersion:'1.0',transactionType:tx.type,control:tx.control,reference:headers[0].elements[index],status:'needs_review'};
}
