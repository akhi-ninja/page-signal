import {summarizeInventory} from './inventory.mjs';
const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
export function proposeWarehouseTransfer({id,fromWarehouseId,toWarehouseId,sku,lotId,quantity,movements}){
 id=str(id,'id');fromWarehouseId=str(fromWarehouseId,'source');toWarehouseId=str(toWarehouseId,'destination');sku=str(sku,'sku');lotId=str(lotId,'lot');
 if(fromWarehouseId===toWarehouseId||!Number.isSafeInteger(quantity)||quantity<=0)throw new TypeError('Invalid transfer');
 const balance=summarizeInventory(movements).find(x=>x.warehouseId===fromWarehouseId&&x.sku===sku&&x.lotId===lotId)?.quantity??0;
 if(balance<quantity)return {status:'insufficient_stock',available:balance,movements:[]};
 const pair=[{id:id+':issue',warehouseId:fromWarehouseId,sku,lotId,quantity,kind:'issue'},{id:id+':receipt',warehouseId:toWarehouseId,sku,lotId,quantity,kind:'receipt'}];
 summarizeInventory([...movements,...pair]);
 return {status:'proposed',movements:pair};
}
export function allocateLandedCost({costMinor,lines}){
 if(!Number.isSafeInteger(costMinor)||costMinor<0||!Array.isArray(lines)||!lines.length)throw new TypeError('Invalid cost allocation');
 const seen=new Set();let weight=0n;
 const rows=lines.map(l=>{const id=str(l.id,'line id');if(seen.has(id)||!Number.isSafeInteger(l.weight)||l.weight<=0)throw new TypeError('Invalid allocation line');seen.add(id);weight+=BigInt(l.weight);return {id,weight:BigInt(l.weight)};});
 const total=BigInt(costMinor);let remaining=total;
 const result=rows.map(l=>{const n=total*l.weight;const amount=n/weight;remaining-=amount;return {id:l.id,amount,remainder:n%weight};});
 const sorted=[...result].sort((a,b)=>a.remainder===b.remainder?(a.id<b.id?-1:a.id>b.id?1:0):a.remainder>b.remainder?-1:1);
 for(let i=0;remaining>0n;i++,remaining--)sorted[i].amount++;
 return {schemaVersion:'1.0',allocations:result.map(l=>({id:l.id,costMinor:Number(l.amount)})),status:'proposed'};
}
