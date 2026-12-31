export interface BusinessIdentity {
  legalName: string;
  address?: string | null;
  jurisdiction?: string | null;
  registrationNumber?: string | null;
  duns?: string | null;
}

export interface BusinessCandidate extends BusinessIdentity {
  id: string;
  source: string;
  evidence: string;
}

export interface BusinessMatch {
  id: string;
  source: string;
  evidence: string;
  signals: (keyof BusinessIdentity)[];
  conflicts: (keyof BusinessIdentity)[];
  status: 'conflict' | 'candidate' | 'insufficient_evidence';
}

export interface Resolution {
  status: 'ambiguous' | 'candidate_review' | 'unresolved';
  matches: BusinessMatch[];
  requiresHumanReview: true;
}

export function resolveBusinessCandidates(options: {
  submitted: BusinessIdentity;
  candidates: readonly BusinessCandidate[];
}): Resolution;
