import type { Server } from 'node:http';

export interface SubmissionPrincipal {
  /** Unique 24–256 printable ASCII characters without spaces. */
  token: string;
  tenant: string;
  actor: string;
  /** Restrict this principal to inspecting its tenant's submissions and reading reviewed exports. */
  readOnly?: boolean;
}

export interface SubmissionServerOptions {
  principals: readonly SubmissionPrincipal[];
  /** Absolute lifetime from creation. Default 900,000 ms. */
  ttlMs?: number;
  /** Per-tenant session capacity. Default 16. */
  maxSessions?: number;
  /** Rolling request budget per tenant. Default 120. */
  requestsPerMinute?: number;
  /** Rolling upload budget per tenant. Default 20. */
  uploadsPerMinute?: number;
}

export declare function createSubmissionServer(options: SubmissionServerOptions): Server;

/** Only use trusted server-owned adapters. The host must enforce expiry and atomic writes. */
export interface StoredReview {
  tenant: string;
  expires: number;
  session: Pick<import('@pagesignal/review').ReviewSession, 'snapshot' | 'requests' | 'decide' | 'approve' | 'replace' | 'exportReviewed'>;
}
export interface SubmissionStore<T extends StoredReview> {
  create(id: string, tenant: string, expires: number, view: import('@pagesignal/review').ReviewSnapshot, capacity: number, actor: string): Promise<boolean>;
  read(id: string, tenant: string): Promise<T | undefined>;
  /** Compare the stored version with the one in entry. A null snapshot requests deletion. */
  commit(id: string, entry: T, next: import('@pagesignal/review').ReviewSnapshot | null, actor: string): Promise<boolean>;
}
export declare function createHostedHandler<T extends StoredReview>(
  options: SubmissionServerOptions,
  store: SubmissionStore<T>
): import('node:http').RequestListener;
