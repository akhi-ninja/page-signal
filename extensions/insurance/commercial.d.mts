import type { Evidence, Submission, SubmissionInput } from './index.mjs';

interface LineField {
  'commercial-property': 'propertyAddress';
  'general-liability': 'annualRevenue';
  'commercial-auto': 'fleetSize';
  'workers-compensation': 'annualPayroll';
}

export type CommercialLine = keyof LineField;
export type CommercialKey<Line extends CommercialLine> =
  | 'namedInsured' | 'effectiveDate' | 'businessDescription' | 'mailingAddress' | LineField[Line];

export interface CommercialProfile<Line extends string = string, Key extends string = string> {
  version: string;
  lineOfBusiness: Line;
  fields: readonly { key: Key; aliases: readonly string[]; required: boolean }[];
}

export interface FieldFinding<Key extends string = string> {
  field: Key;
  reason: 'conflict' | 'missing' | 'missing_evidence';
}

export interface PreparedSubmission<Line extends string = string, Key extends string = string> extends Submission<Line> {
  profileVersion: string;
  fields: Record<Key, { value: string | null; sources: Evidence[] }>;
  findings: FieldFinding<Key>[];
}

export function commercialProfile<Line extends CommercialLine>(lineOfBusiness: Line): {
  version: '1.0';
  lineOfBusiness: Line;
  fields: { key: CommercialKey<Line>; aliases: string[]; required: boolean }[];
};

export function prepareCommercialSubmission<Line extends CommercialLine>(
  input: SubmissionInput<Line>
): PreparedSubmission<Line, CommercialKey<Line>>;
export function prepareCommercialSubmission<Line extends string, Key extends string>(
  input: SubmissionInput<Line>, profile: CommercialProfile<Line, Key>
): PreparedSubmission<Line, Key>;
