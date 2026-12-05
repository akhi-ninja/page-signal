import { normalizeDocuments } from './evidence.mjs';
export function preparePatientIntake(documents){
 return normalizeDocuments(documents,{patientId:['Patient ID','Medical record number','MRN'],patientName:['Patient name','Full name'],dateOfBirth:['Date of birth','DOB'],providerName:['Provider name','Referring provider']});
}
export function createPatientReference({id,identifierSystem,identifierValue}){
 for(const v of [id,identifierSystem,identifierValue]) if(typeof v!=='string'||!v.trim()) throw new TypeError('Patient reference requires nonempty identifiers');
 return {schemaVersion:'1.0',id:id.trim(),identifier:{system:identifierSystem.trim(),value:identifierValue.trim()},status:'unverified'};
}
