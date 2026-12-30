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
  /** Per-process capacity. Default 16. */
  maxSessions?: number;
}

export declare function createSubmissionServer(options: SubmissionServerOptions): Server;
