import type { Finding, ReviewEvent, ReviewResult, SubmissionDocument } from '@pagesignal/submission';

export type ReviewDecision = { reviewer: string; note: string } & (
  | { action: 'select'; index: number }
  | { action: 'request' | 'reopen'; index?: never }
);
export type Signoff = ReviewEvent & { action: 'reviewed'; reviewer: string };
export interface ReviewSnapshot {
  version: number;
  revision: number;
  documents: SubmissionDocument[];
  result: ReviewResult;
  pending: Finding[];
  history: ReviewEvent[];
  signoff: Signoff | null;
}
export interface ReviewedSubmission extends ReviewResult {
  schema: 'pagesignal.property-review/2.1-preview';
  currency: 'USD';
  amountUnit: 'cents';
  status: 'reviewed';
  revision: number;
  documents: SubmissionDocument[];
  history: ReviewEvent[];
  reviewed: Signoff;
  total: number;
  count: number;
}
export class VersionConflict extends Error { readonly code: 'VERSION_CONFLICT' }
export class ReviewSession {
  constructor(documents?: readonly SubmissionDocument[]);
  snapshot(): ReviewSnapshot;
  replace(documents: readonly SubmissionDocument[], expectedVersion: number): ReviewSnapshot;
  decide(id: string, decision: ReviewDecision, expectedVersion: number): ReviewSnapshot;
  approve(reviewer: string, expectedVersion: number): ReviewSnapshot;
  requests(): string;
  exportReviewed(): ReviewedSubmission;
}
