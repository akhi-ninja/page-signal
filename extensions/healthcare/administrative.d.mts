import type { PatientReference } from './index.mjs';

export type HealthcareDocumentKind =
  | 'patient-intake' | 'referral' | 'prior-authorization' | 'explanation-of-benefits'
  | 'claim' | 'laboratory-report' | 'unknown';
export function classifyHealthcareDocument(result?: { document_title?: string | null } | null): {
  kind: HealthcareDocumentKind;
  status: 'needs_review';
  sourceTitle: string | null;
};
export function toPatientResource(reference: Pick<PatientReference, 'status' | 'identifier'>): {
  resourceType: 'Patient';
  identifier: [PatientReference['identifier']];
};
export interface ProviderReference {
  schemaVersion: '1.0';
  status: 'unverified';
  id: string;
  name: string;
  npi?: string;
}
export function createProviderReference(input: { id: string; name: string; npi?: string }): ProviderReference;
