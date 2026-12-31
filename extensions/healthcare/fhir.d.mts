import type { ClaimDraft } from './claims.mjs';
import type { CoverageReference } from './coverage.mjs';

type Reference<T extends string> = { reference: `${T}/${string}` };
export interface Coding { system: string; code: string }
type Concept = { coding: [Coding] };
export interface Money { value: number; currency: string }
export interface ClaimMapping {
  claimType: Coding;
  priority: Coding;
  minorUnitDigits: 0 | 1 | 2 | 3;
}
/** Partial resources for review. These mappings do not validate FHIR conformance. */
export interface CoverageResource {
  resourceType: 'Coverage';
  status: 'draft';
  beneficiary: Reference<'Patient'>;
  payor: [Reference<'Organization'>];
  subscriberId: string;
  period: CoverageReference['period'];
}
export interface ClaimResource {
  resourceType: 'Claim';
  status: 'draft';
  use: 'claim';
  type: Concept;
  priority: Concept;
  patient: Reference<'Patient'>;
  provider: Reference<'Organization'>;
  insurer: Reference<'Organization'>;
  item: { sequence: number; productOrService: Concept; servicedDate: string; net: Money }[];
  total: Money;
}
export function toCoverageResource(coverage: CoverageReference): CoverageResource;
export function toClaimResource(claim: ClaimDraft, mapping: ClaimMapping): ClaimResource;
