import type { FieldValue } from './index.mjs';
import type { FieldType } from './intelligence.mjs';

export interface DiscoveredPath { path: string[]; value: FieldValue }
export interface DiscoveryTarget { definition: string; type: FieldType }
export interface DiscoveryEvidence extends DiscoveredPath { id: string; source: string }
export interface Proposal {
  id: string;
  reason: string;
  relevance: 'match' | 'possible' | 'not_match';
}
export interface DiscoveryCandidate extends DiscoveryEvidence, Proposal { eligible: boolean }
export type DiscoveryResult = {
  candidates: DiscoveryCandidate[];
  unassessedCount: number;
  requiresReview: true;
} & (
  | { status: 'candidate'; recommended: DiscoveryCandidate & { eligible: true; relevance: 'match' } }
  | { status: 'unresolved' | 'conflict'; recommended: null }
);
export function discoverPaths(response: unknown): DiscoveredPath[];
export function discoverField(input: {
  target: DiscoveryTarget;
  sources: readonly { id: string; response: unknown }[];
  propose: (input: {
    target: DiscoveryTarget;
    evidence: DiscoveryEvidence[];
  }) => readonly Proposal[] | PromiseLike<readonly Proposal[]>;
}): Promise<DiscoveryResult>;
