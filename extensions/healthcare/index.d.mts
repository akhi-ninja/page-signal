/** A page extraction can include empty, unchecked or illegible fields. */
export interface IntakeField {
  label: string;
  state?: string;
  value?: string | null;
  evidence?: string | null;
}
export interface IntakeDocument {
  id: string;
  pages: readonly {
    page: number;
    result: { fields: readonly IntakeField[] };
  }[];
}
export type IntakeKey = 'patientId' | 'patientName' | 'dateOfBirth' | 'providerName';
export interface IntakeSource {
  documentId: string;
  page: number;
  label: string;
  value: string;
  excerpt: string | null;
}
export interface PatientIntake {
  schemaVersion: '1.0';
  status: 'needs_review';
  fields: Record<IntakeKey, { value: string | null; sources: IntakeSource[] }>;
  findings: { key: IntakeKey; reason: 'conflict' | 'missing' | 'missing_evidence' }[];
}
export interface PatientReference {
  schemaVersion: '1.0';
  status: 'unverified';
  id: string;
  identifier: { system: string; value: string };
}
export function preparePatientIntake(documents: readonly IntakeDocument[]): PatientIntake;
export function createPatientReference(input: {
  id: string;
  identifierSystem: string;
  identifierValue: string;
}): PatientReference;
