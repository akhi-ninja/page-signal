import type { SovRow } from '@pagesignal/sov';
import type { ReviewSnapshot, ReviewedSubmission } from '@pagesignal/review';

export interface RemoteSubmission extends ReviewSnapshot { id: string }
export type RemoteDecision = { note: string } & (
  | { action: 'select'; index: number }
  | { action: 'request' | 'reopen'; index?: never }
);
export class SubmissionApiError extends Error {
  constructor(status: number, code: string, message: string);
  readonly status: number;
  readonly code: string;
}
export interface SubmissionClient {
  readSov(file: File, signal?: AbortSignal): Promise<SovRow[]>;
  create(files: readonly File[], signal?: AbortSignal): Promise<RemoteSubmission>;
  get(id: string, signal?: AbortSignal): Promise<RemoteSubmission>;
  replace(id: string, version: number, files: readonly File[], signal?: AbortSignal): Promise<RemoteSubmission>;
  decide(id: string, version: number, findingId: string, decision: RemoteDecision, signal?: AbortSignal): Promise<RemoteSubmission>;
  requests(id: string, signal?: AbortSignal): Promise<string>;
  approve(id: string, version: number, signal?: AbortSignal): Promise<RemoteSubmission>;
  exportReviewed(id: string, signal?: AbortSignal): Promise<ReviewedSubmission>;
  delete(id: string, version: number, signal?: AbortSignal): Promise<void>;
}
export function createSubmissionClient(options: {
  baseUrl: string | URL;
  token: string | (() => string | Promise<string>);
  fetch?: typeof fetch;
}): SubmissionClient;
