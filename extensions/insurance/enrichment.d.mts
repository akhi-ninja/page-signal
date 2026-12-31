export interface EnrichmentRequest {
  synthetic: true;
  provider: string;
  field: string;
  subject: string;
}

export interface LookupValue {
  value: string | number | boolean;
  evidence: string;
}

export interface SyntheticProvider {
  id: string;
  synthetic: true;
  lookup(request: { field: string; subject: string; signal: AbortSignal }): LookupValue | PromiseLike<LookupValue>;
}

export type EnrichmentResult = EnrichmentRequest & (
  | { status: 'unavailable' | 'budget_exhausted' }
  | ({ status: 'candidate'; retrievedAt: string } & LookupValue)
);

export function enrichSynthetic(options: {
  requests: readonly EnrichmentRequest[];
  providers: readonly SyntheticProvider[];
  maxCalls?: number;
  timeoutMs?: number;
}): Promise<{
  synthetic: true;
  calls: number;
  results: EnrichmentResult[];
  findings: { subject: string; field: string; reason: 'conflicting_candidates'; providers: string[] }[];
  status: 'needs_review';
}>;
