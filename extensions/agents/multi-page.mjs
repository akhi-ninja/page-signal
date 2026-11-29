import {verifyFieldEvidence,validateDocumentOutput} from './document-review.mjs';

const boundedText = value => typeof value === 'string' && value.length <= 20000;
const scalar = value => value === null || boundedText(value);
const validField = f => f && typeof f === 'object' && boundedText(f.label) && f.label.trim() &&
  scalar(f.section) && scalar(f.value) && scalar(f.evidence) &&
  ['filled','blank','illegible','checked','unchecked'].includes(f.state);

/**
 * Reconcile explicitly partitioned document pages; never join rows or infer a missing value.
 * Cross-page field matching requires a caller-supplied documentId on every participating page.
 */
export function reconcileDocumentPages(pages, {maxPages=32}={}) {
 if(!Number.isInteger(maxPages) || maxPages<1 || maxPages>100) throw new Error('Invalid page limit');
 if(!Array.isArray(pages) || !pages.length || pages.length>maxPages) throw new Error('Invalid pages');
 const seenPages=new Set(), groups=new Map(), partitionTypes=new Map(), tables=[], issues=[];
 let fieldCount=0, tableCount=0;
 for(const p of pages){
  if(!p || !Number.isSafeInteger(p.pageNumber) || p.pageNumber<1 || seenPages.has(p.pageNumber) ||
    !boundedText(p.text) || !p.result || !Array.isArray(p.result.fields) ||
    !Array.isArray(p.result.tables) || p.result.fields.length>1000 || p.result.tables.length>100)
   throw new Error('Invalid page result');
  seenPages.add(p.pageNumber);
  fieldCount+=p.result.fields.length;
  tableCount+=p.result.tables.length;
  if(fieldCount>3000 || tableCount>250) throw new Error('Document reconciliation limit exceeded');
  const hasDocumentId=typeof p.documentId==='string' && p.documentId.trim() &&
    p.documentId.length<=256 && !p.documentId.startsWith('page:');
  const partition=hasDocumentId ? p.documentId : 'page:'+p.pageNumber;
  if(!hasDocumentId)
   issues.push({code:'boundary_unverified',pageNumber:p.pageNumber});
  const documentType=boundedText(p.result.document_type) && p.result.document_type.trim() &&
    p.result.document_type.length<=256 ? p.result.document_type : 'unknown';
  if(documentType==='unknown') issues.push({code:'document_type_unverified',pageNumber:p.pageNumber});
  if(hasDocumentId){
   if(partitionTypes.has(partition) && partitionTypes.get(partition)!==documentType)
    issues.push({code:'mixed_document_types',pageNumber:p.pageNumber,documentId:partition});
   else partitionTypes.set(partition,documentType);
  }
  const validation=validateDocumentOutput(p.result,p.text);
  if(validation.issues.length) issues.push({code:'page_validation',pageNumber:p.pageNumber,details:validation.issues});
  for(const [fieldIndex,f] of p.result.fields.entries()){
   if(!validField(f)){
    issues.push({code:'invalid_field',pageNumber:p.pageNumber,fieldIndex});
    continue;
   }
   const evidenceStatus=verifyFieldEvidence([f],p.text)[0].status;
   const key=JSON.stringify([partition,documentType,f.section,f.label]);
   if(!groups.has(key))groups.set(key,{documentId:partition,documentType,section:f.section,label:f.label,sources:[]});
   groups.get(key).sources.push({
    pageNumber:p.pageNumber,fieldIndex:fieldIndex,value:f.value,state:f.state,
    evidence:f.evidence,evidenceStatus
   });
  }
  for(const [tableIndex,t] of p.result.tables.entries()){
   const isValid=t && Array.isArray(t.columns) && t.columns.length>0 && t.columns.length<=100 &&
    t.columns.every(boundedText) && Array.isArray(t.rows) && t.rows.length<=1000 &&
    t.rows.every(row=>Array.isArray(row)&&row.length===t.columns.length&&row.every(scalar));
   const evidenceGood=isValid && Array.isArray(t.rowEvidence) && t.rowEvidence.length===t.rows.length &&
    t.rowEvidence.every((e,j)=>boundedText(e)&&e.trim()&&p.text.includes(e)&&
     t.rows[j].every(v=>v===null || (v.trim() && e.includes(v))));
   tables.push({
    documentId:partition,documentType,pageNumber:p.pageNumber,tableIndex,
    status:evidenceGood?'literal_match':'needs_review',
    columns:isValid?[...t.columns]:[],
    rows:isValid?t.rows.map(row=>[...row]):[],
    rowEvidence:isValid&&Array.isArray(t.rowEvidence)&&t.rowEvidence.length<=1000&&t.rowEvidence.every(scalar)?[...t.rowEvidence]:[]
   });
   if(!evidenceGood)issues.push({code:'table_needs_review',pageNumber:p.pageNumber,tableIndex});
  }
 }
 if(pages.length>1 && pages.some(p=>!p.documentId))
  issues.push({code:'cross_page_join_disabled'});
 const fields=[];
 for(const group of groups.values()){
  const sources=group.sources.sort((a,b)=>a.pageNumber-b.pageNumber||a.fieldIndex-b.fieldIndex);
  const values=[...new Set(sources.filter(s=>s.value!==null).map(s=>s.value))];
  const conflict=values.length>1;
  const fullyVerified=!conflict && values.length===1 && sources.every(s=>s.state==='filled'&&
   s.value===values[0]&&s.evidenceStatus==='literal_match');
  const status=conflict?'conflict':fullyVerified?'literal_match':'needs_review';
  fields.push({...group,value:fullyVerified?values[0]:null,status});
  if(status!=='literal_match')issues.push({
   code:conflict?'field_conflict':'field_needs_review',
   documentId:group.documentId,label:group.label,section:group.section,
   pageNumbers:[...new Set(sources.map(s=>s.pageNumber))]
  });
 }
 fields.sort((a,b)=>a.sources[0].pageNumber-b.sources[0].pageNumber||
  a.sources[0].fieldIndex-b.sources[0].fieldIndex);
 tables.sort((a,b)=>a.pageNumber-b.pageNumber||a.tableIndex-b.tableIndex);
 return {status:issues.length?'needs_review':'checks_passed',fields,tables,issues};
}
