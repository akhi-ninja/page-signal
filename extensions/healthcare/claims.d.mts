export interface ClaimLine {
  id: string;
  /** Calendar date in YYYY-MM-DD format. */
  serviceDate: string;
  codeSystem: string;
  code: string;
  /** Nonnegative safe integer in currency minor units. */
  amountMinor: number;
}
interface DraftIdentifiers {
  id: string;
  patientId: string;
  payerId: string;
  providerId: string;
}
export interface ClaimInput extends DraftIdentifiers {
  currency: string;
  lines: readonly ClaimLine[];
}
export interface ClaimDraft extends ClaimInput {
  schemaVersion: '1.0';
  status: 'draft';
  lines: ClaimLine[];
  totalMinor: number;
}
export interface PriorAuthorizationInput extends DraftIdentifiers {
  serviceCode: string;
  codeSystem: string;
  serviceDate: string;
}
export interface PriorAuthorizationDraft extends PriorAuthorizationInput {
  schemaVersion: '1.0';
  status: 'not_submitted';
}
export function createClaimDraft(input: ClaimInput): ClaimDraft;
export function createPriorAuthorizationDraft(input: PriorAuthorizationInput): PriorAuthorizationDraft;
