import {normalizeDocuments} from './evidence.mjs';
const str=(v,n)=>{if(typeof v!=='string'||!v.trim())throw new TypeError(n+' required');return v.trim();};
const amount=(v)=>{if(!Number.isSafeInteger(v)||v<0)throw new TypeError('Expected nonnegative integer minor units');return v;};
export function createSupplier({id,name}){return {schemaVersion:'1.0',id:str(id,'id'),name:str(name,'name'),status:'unverified'};}
export function prepareInvoice(documents){return normalizeDocuments(documents,{invoiceNumber:['Invoice number','Invoice no'],purchaseOrderNumber:['PO number','Purchase order number'],supplierName:['Supplier name','Vendor name'],currency:['Currency','Currency code'],total:['Invoice total','Total amount']});}
// Keep missing or invalid references reviewable without coercing them to strings.
const matches = (actual, expected) => typeof actual === 'string' && actual.trim() === expected;
export function reconcileProcurement({order,receipt,invoice}){
 const currency=str(order.currency,'currency');if(!/^[A-Z]{3}$/.test(currency))throw new TypeError('Invalid currency format');
 const po=str(order.id,'order id'),supplier=str(order.supplierId,'supplier id');
 const findings=[];
 for(const [kind,record] of [['receipt',receipt],['invoice',invoice]]){
 if(!matches(record.orderId,po))findings.push({kind,reason:'order_mismatch'});
 if(!matches(record.supplierId,supplier))findings.push({kind,reason:'supplier_mismatch'});
 }
 if(!matches(invoice.currency,currency))findings.push({kind:'invoice',reason:'currency_mismatch'});
 const index=(lines,kind)=>{if(!Array.isArray(lines))throw new TypeError('Expected lines');const m=new Map();for(const l of lines){const id=str(l.lineId,'line id');if(m.has(id))throw new TypeError('Duplicate line id');const quantity=amount(l.quantity);if(!quantity)throw new TypeError('Quantity must be positive');m.set(id,{quantity,...(kind==='receipt'?{}:{unitPriceMinor:amount(l.unitPriceMinor)})});}return m;};
 const o=index(order.lines,'order'),r=index(receipt.lines,'receipt'),i=index(invoice.lines,'invoice');
 if(!o.size)findings.push({reason:'empty_order'});
 for(const id of new Set([...o.keys(),...r.keys(),...i.keys()])){
 const a=o.get(id),b=r.get(id),c=i.get(id);
 if(!a||!b||!c){findings.push({lineId:id,reason:'missing_line'});continue;}
 if(a.quantity!==b.quantity||b.quantity!==c.quantity)findings.push({lineId:id,reason:'quantity_mismatch'});
 if(a.unitPriceMinor!==c.unitPriceMinor)findings.push({lineId:id,reason:'price_mismatch'});
 }
 return {schemaVersion:'1.0',orderId:po,findings,status:'needs_review'};
}
