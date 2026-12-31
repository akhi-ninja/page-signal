import type { StoredReview, SubmissionStore } from '@pagesignal/submission-api';

/** Private JSON store with atomic create and compare-and-swap operations. */
export interface ConditionalStorage {
  read(key: string): Promise<{ value: unknown; etag: string } | undefined>;
  /** Without an etag this MUST only create. Return false only on a precondition conflict. */
  write(key: string, value: unknown, etag?: string): Promise<boolean>;
  remove(key: string, etag: string): Promise<void>;
  keys(prefix: string): AsyncIterable<string>;
  /** Return at most limit keys, omitting the cursor on the final page. Enables
   * cross-process resumption. Keys-only adapters resume within a single store. */
  listPage?(prefix: string, cursor: string | undefined, limit: number):
    Promise<{ keys: string[]; cursor?: string }>;
}
/** Sanitized partial result. Counts include no record identifiers or storage errors. */
export declare class CleanupError extends Error {
  constructor(failed: number, archived: number);
  readonly failed: number;
  readonly archived: number;
}
export declare function createDurableStore(
  storage: ConditionalStorage, options?: {
    auditDays?: number;
    /** Maximum session keys per call. Archive scans visit up to twice this many
     * keys to outpace new receipts. Defaults to 32. Range 1–100. */
    cleanupBatchSize?: number;
  }
): SubmissionStore<StoredReview> & {
  /** Return archived session count, or reject with CleanupError after both sweeps. */
  cleanup(): Promise<number>;
};
