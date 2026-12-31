import type { BusinessCandidate, BusinessIdentity, BusinessMatch, Resolution } from './entity-resolution.mjs';

export interface ClearanceAccount extends BusinessCandidate {
  submissions: readonly {
    id: string;
    lineOfBusiness: string;
    status: 'open' | 'closed' | 'bound' | 'declined';
  }[];
}

export type ClearanceFinding = { accountId: string; source: string; evidence: string } & (
  | { reason: 'potential_duplicate'; submissionId: string }
  | { reason: 'identity_conflict'; fields: (keyof BusinessIdentity)[] }
);

export function reviewAccountClearance(options: {
  synthetic: true;
  submission: { id: string; lineOfBusiness: string; business: BusinessIdentity };
  accounts: readonly ClearanceAccount[];
}): {
  synthetic: true;
  submissionId: string;
  status: 'needs_review';
  identityStatus: Resolution['status'];
  matches: BusinessMatch[];
  findings: ClearanceFinding[];
  requiresHumanReview: true;
};
