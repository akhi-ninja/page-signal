import type { Evidence, Submission, SubmissionInput } from './index.mjs';
import type { AcordIdentification, FormRevision } from './acord.mjs';
import type { CommercialKey, CommercialLine, CommercialProfile, FieldFinding } from './commercial.mjs';

export interface MappingProfile extends FormRevision {
  version: string;
  fields: readonly { key: string; aliases: readonly string[] }[];
}
export interface MappedEvidence extends Evidence, FormRevision {
  mappingVersion: string;
}

export type MappingIssue = Exclude<AcordIdentification['status'], 'candidate'> | 'profile_missing' | 'confirmation_required';
export type MappingFinding<Key extends string = string> =
  | FieldFinding<Key>
  | { documentId: string; page: number; reason: MappingIssue };

export interface MappedSubmission<Line extends string = string, Key extends string = string> extends Submission<Line> {
  profileVersion: string;
  pages: (AcordIdentification & { documentId: string; mappingStatus: 'mapped' | MappingIssue; profileVersion: string | null })[];
  fields: Record<Key, { value: string | null; sources: MappedEvidence[] }>;
  findings: MappingFinding<Key>[];
}

export function mapAcordSubmission<Line extends CommercialLine>(
  input: SubmissionInput<Line>, profiles: readonly MappingProfile[]
): MappedSubmission<Line, CommercialKey<Line>>;
export function mapAcordSubmission<Line extends string, Key extends string>(
  input: SubmissionInput<Line>, profiles: readonly MappingProfile[], commercial: CommercialProfile<Line, Key>
): MappedSubmission<Line, Key>;
