const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
const qty=v=>{if(!Number.isSafeInteger(v)||v<=0)throw new TypeError('Expected positive integer quantity');return v;};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new TypeError('Invalid date');return v;};
export function createWarehouse({id,name}){return {schemaVersion:'1.0',id:str(id,'id'),name:str(name,'name')};}
export function createLot({id,sku,expirationDate}){return {schemaVersion:'1.0',id:str(id,'id'),sku:str(sku,'sku'),...(expirationDate===undefined?{}:{expirationDate:date(expirationDate)})};}
export function convertToBaseUnits(quantity,unitsPerPack){const n=qty(quantity)*qty(unitsPerPack);if(!Number.isSafeInteger(n))throw new RangeError('Quantity overflow');return n;}
export function summarizeInventory(movements){
 if(!Array.isArray(movements))throw new TypeError('Expected movements');
 const ids=new Set(),balances=new Map();
 for(const m of movements){
 const id=str(m.id,'movement id');if(ids.has(id))throw new TypeError('Duplicate movement');ids.add(id);
 const warehouseId=str(m.warehouseId,'warehouse'),sku=str(m.sku,'sku'),lotId=str(m.lotId,'lot');
 if(!['receipt','issue'].includes(m.kind))throw new TypeError('Invalid movement kind');
 const key=JSON.stringify([warehouseId,sku,lotId]),prior=balances.get(key)?.quantity??0;
 const quantity=prior+(m.kind==='receipt'?1:-1)*qty(m.quantity);
 if(!Number.isSafeInteger(quantity)||quantity<0)throw new RangeError('Invalid stock balance');
 balances.set(key,{warehouseId,sku,lotId,quantity});
 }
 return [...balances.values()];
}
export function allocateFEFO(lots,quantity,asOf){
 qty(quantity);date(asOf);if(!Array.isArray(lots))throw new TypeError('Expected lots');
 const ids=new Set();const eligible=lots.map(l=>{const id=str(l.id,'lot');if(ids.has(id))throw new TypeError('Duplicate lot');ids.add(id);return {id,expirationDate:date(l.expirationDate),quantity:qty(l.quantity)};}).filter(l=>l.expirationDate>asOf).sort((a,b)=>a.expirationDate.localeCompare(b.expirationDate)||a.id.localeCompare(b.id));
 let remaining=quantity;const allocations=[];for(const l of eligible){if(!remaining)break;const n=Math.min(remaining,l.quantity);allocations.push({lotId:l.id,quantity:n});remaining-=n;}
 return {allocations,unallocated:remaining,status:'proposed'};
}
