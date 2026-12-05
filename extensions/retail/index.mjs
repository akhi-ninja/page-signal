import { normalizeDocuments } from './evidence.mjs';
export function preparePurchaseOrder(documents){
 return normalizeDocuments(documents,{purchaseOrderNumber:['PO number','Purchase order number'],supplierName:['Supplier name','Vendor name'],orderDate:['Order date','Purchase order date'],currency:['Currency','Currency code']});
}
export function createProduct({sku,name,gtin}){
 for(const v of [sku,name]) if(typeof v!=='string'||!v.trim()) throw new TypeError('SKU and name required');
 if(gtin!==undefined){
  if(typeof gtin!=='string'||!/^\d{8}$|^\d{12,14}$/.test(gtin)) throw new TypeError('Invalid GTIN format');
  const digits=[...gtin].map(Number),check=digits.pop();
  if((10-digits.reverse().reduce((s,d,i)=>s+d*(i%2?1:3),0)%10)%10!==check) throw new TypeError('Invalid GTIN check digit');
 }
 return {schemaVersion:'1.0',sku:sku.trim(),name:name.trim(),...(gtin===undefined?{}:{gtin})};
}
