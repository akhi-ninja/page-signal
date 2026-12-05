// Explicit delimiters; structural tokenization, not X12/EDIFACT validation.
export function parseEDI(text,{segment='~',element='*',maxSegments=10000}={}){
 if(typeof text!=='string'||text.length>5000000||typeof segment!=='string'||typeof element!=='string'||segment.length!==1||element.length!==1||segment===element||/\s/.test(segment+element)||!Number.isSafeInteger(maxSegments)||maxSegments<1||maxSegments>100000)throw new TypeError('Invalid EDI input');
 const parts=text.split(segment);if(parts.at(-1).trim()==='')parts.pop();
 if(!parts.length||parts.length>maxSegments)throw new RangeError('Invalid segment count');
 return parts.map((part,index)=>{const [tag,...elements]=part.trim().split(element);if(!/^[A-Z0-9]{2,3}$/.test(tag))throw new TypeError('Invalid segment tag');return {index:index+1,tag,elements};});
}
export function findSegments(segments,tag){if(!Array.isArray(segments)||typeof tag!=='string')throw new TypeError('Invalid search');return segments.filter(s=>s.tag===tag);}
