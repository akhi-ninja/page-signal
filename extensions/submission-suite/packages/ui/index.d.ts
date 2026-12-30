import type { ReviewSession, ReviewSnapshot, ReviewedSubmission } from '@pagesignal/review';

export interface SubmissionReviewOptions {
  session: ReviewSession;
  reviewer: string;
  /** Set to the current snapshot version after an external update. */
  version?: number;
  onChange?: (snapshot: ReviewSnapshot) => void;
  onError?: (error: Error) => void;
  onExport?: (submission: ReviewedSubmission) => void;
}

export interface SubmissionReviewHandle {
  update(options: SubmissionReviewOptions): void;
  refresh(): void;
  destroy(): void;
}

export declare function mountSubmissionReview(
  host: HTMLElement,
  options: SubmissionReviewOptions
): SubmissionReviewHandle;
