import type { PreparedSubmission } from './commercial.mjs';

export interface Embedding {
  model: string;
  vector: readonly number[];
}

export interface Similarity {
  id: string;
  similarity: number;
}

export function rankSimilarBusinesses(
  query: Embedding, references: readonly (Embedding & { id: string })[], limit?: number
): Similarity[];

export interface Concept {
  id: string;
  label: string;
  question: string;
  evidence: { text: string; start: number; end: number; qualified: boolean }[];
}
export interface Industry extends Concept {
  naics: string;
  sic: string;
}

export interface BusinessReview {
  schemaVersion: '1.0';
  model: 'pagesignal-commercial-concepts-v1';
  status: 'needs_review';
  reason: null | 'missing_description' | 'unknown_industry' | 'multiple_industries' | 'conflicting_description'
    | 'description_too_long' | 'missing_evidence';
  industries: (Industry & { qualified: false })[];
  activities: (Concept & { qualified: false })[];
  qualified: ((Industry | Concept) & { qualified: true })[];
  similar: (Similarity & { label: string; description: string; shared: string[]; synthetic: true })[];
  sources: { documentId: string; page: number; excerpt: string }[];
}

export function analyzeBusiness(description: string): BusinessReview;
export function reviewBusinessDescription(submission: Pick<PreparedSubmission, 'fields' | 'findings'>): BusinessReview;
