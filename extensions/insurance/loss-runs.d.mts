export interface LossAmounts {
  paidMinor: number;
  reserveMinor: number;
  incurredMinor: number;
}

export interface ClaimIdentity {
  carrier: string;
  policyNumber: string;
  claimNumber: string;
}

export interface LossRunRow extends ClaimIdentity, LossAmounts {
  id: string;
  documentId: string;
  page: number;
  currency: string;
  lossDate: string;
  valuationDate: string;
  status: 'open' | 'closed' | 'reopened' | 'unknown';
  evidence?: string | null;
  coverage?: string | null;
  description?: string | null;
}

export interface LossRunInput {
  currency: string;
  rows: readonly LossRunRow[];
}
export type LossFinding =
  | { rowId: string; reason: 'missing_identity' | 'currency_mismatch' | 'invalid_dates' | 'invalid_status'
      | 'unknown_status' | 'invalid_amount' | 'incurred_mismatch' | 'negative_amount_review' | 'missing_evidence' }
  | { rowIds: string[]; reason: 'conflicting_latest_snapshots' | 'duplicate_snapshot' };

export interface ReconciledLosses {
  currency: string;
  claims: (ClaimIdentity & { latest: LossRunRow | null; snapshots: LossRunRow[] })[];
  findings: LossFinding[];
  provisionalTotals: LossAmounts;
  totalsComplete: boolean;
  status: 'needs_review';
}

export function reconcileLossRuns(input: LossRunInput): ReconciledLosses;
