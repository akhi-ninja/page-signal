export interface CoverageReference {
  schemaVersion: '1.0';
  status: 'unverified';
  id: string;
  patientId: string;
  payerId: string;
  memberId: string;
  period: { start: string; end?: string };
}
/** Dates use YYYY-MM-DD. Calendar validity and period order are checked at runtime. */
export function createCoverageReference(input: {
  id: string;
  patientId: string;
  payerId: string;
  memberId: string;
  start: string;
  end?: string;
}): CoverageReference;
export interface EligibilityRequest {
  schemaVersion: '1.0';
  status: 'not_submitted';
  id: string;
  coverageId: string;
  patientId: string;
  payerId: string;
  serviceDate: string;
}
export function createEligibilityRequest(input: {
  id: string;
  coverage: CoverageReference;
  serviceDate: string;
}): EligibilityRequest;
export function toOrganizationResource(input: {
  identifierSystem: string;
  identifierValue: string;
  name: string;
}): {
  resourceType: 'Organization';
  identifier: [{ system: string; value: string }];
  name: string;
};
