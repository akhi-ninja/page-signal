import type { BaseCheckpointSaver } from '@langchain/langgraph';
import type { SubmissionDocument } from '@pagesignal/submission';
import type { ReviewDecision, ReviewSnapshot, ReviewedSubmission } from '@pagesignal/review';

export type SubmissionCommand = { expectedVersion: number } & (
  | { type: 'decide'; id: string; decision: ReviewDecision }
  | { type: 'replace'; documents: SubmissionDocument[] }
  | { type: 'approve'; reviewer: string }
);
export type SubmissionState = { snapshot: ReviewSnapshot } & (
  | { status: 'needs_review' | 'awaiting_approval'; exported: null }
  | { status: 'reviewed'; exported: ReviewedSubmission }
);
export interface SubmissionWorkflow {
  start(threadId: string, documents: SubmissionDocument[]): Promise<SubmissionState>;
  inspect(threadId: string): Promise<SubmissionState>;
  resume(threadId: string, command: SubmissionCommand): Promise<SubmissionState>;
}
export function createSubmissionWorkflow(options: { checkpointer: BaseCheckpointSaver }): SubmissionWorkflow;
