import type { SubmissionInput } from './index.mjs';
import type { CommercialKey, CommercialLine } from './commercial.mjs';
import type { MappedSubmission, MappingFinding, MappingProfile } from './acord-mapping.mjs';
import type { LossFinding, LossRunInput, ReconciledLosses } from './loss-runs.mjs';

export function reviewSubmission<Line extends CommercialLine>(request: {
  id: string;
  broker: string;
  application: { input: SubmissionInput<Line>; profiles: readonly MappingProfile[] };
  lossHistory: LossRunInput;
}): {
  id: string;
  broker: string;
  application: MappedSubmission<Line, CommercialKey<Line>>;
  lossHistory: ReconciledLosses;
  findings: ((MappingFinding<CommercialKey<Line>> & { module: 'application' }) | (LossFinding & { module: 'lossHistory' }))[];
  status: 'needs_review';
  lossAssociation: 'review_required';
};
