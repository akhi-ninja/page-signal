const scalar=v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v));
export function evaluateRules(record,rules){
 if(!record||typeof record!=='object'||Array.isArray(record)||!Array.isArray(rules))throw new TypeError('Invalid rules input');
 const seen=new Set(),results=[];
 for(const rule of rules){
 if(typeof rule?.id!=='string'||!rule.id.trim()||seen.has(rule.id)||typeof rule.field!=='string'||!rule.field.trim()||!['eq','neq','gt','gte','lt','lte'].includes(rule.operator)||!scalar(rule.value))throw new TypeError('Invalid rule');
 seen.add(rule.id);
 const actual=Object.hasOwn(record,rule.field)?record[rule.field]:undefined;
 const numeric=['gt','gte','lt','lte'].includes(rule.operator);
 if(numeric&&typeof rule.value!=='number')throw new TypeError('Numeric threshold required');
 let outcome='unknown';
 if(scalar(actual)&&typeof actual===typeof rule.value){
 const expected=rule.value;
 const match=rule.operator==='eq'?actual===expected:rule.operator==='neq'?actual!==expected:rule.operator==='gt'?actual>expected:rule.operator==='gte'?actual>=expected:rule.operator==='lt'?actual<expected:actual<=expected;
 outcome=match?'matched':'not_matched';
 }
 results.push({id:rule.id,outcome});
 }
 return {schemaVersion:'1.0',results,status:'needs_review'};
}
