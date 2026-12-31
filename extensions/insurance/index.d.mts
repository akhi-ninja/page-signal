export interface DocumentField {
  label: string;
  state: 'filled' | 'blank' | 'checked' | 'unchecked' | 'illegible';
  value: string | null;
  evidence?: string | null;
  section?: string | null;
}

export interface SubmissionPage {
  page: number;
  text?: string | null;
  confirmedForm?: { formNumber: string; revision: string } | null;
  result: { fields: readonly DocumentField[] };
}

export interface SubmissionInput<Line extends string = string> {
  id: string;
  lineOfBusiness: Line;
  documents: readonly { id: string; pages: readonly SubmissionPage[] }[];
}

export interface Evidence {
  documentId: string;
  page: number;
  label: string;
  value: string;
  excerpt: string | null;
}

export interface Submission<Line extends string = string> {
  id: string;
  lineOfBusiness: Line;
  documentIds: string[];
  evidence: Evidence[];
  status: 'needs_review';
}

export function createSubmission<Line extends string>(input: SubmissionInput<Line>): Submission<Line>;

export type ValidationFinding =
  | { label: string; reason: 'missing' }
  | { label: string; reason: 'conflict' | 'missing_evidence'; candidates: Evidence[] };

export function validateSubmission(
  submission: Pick<Submission, 'id' | 'evidence'>,
  requiredFields: readonly string[]
): { submissionId: string; findings: ValidationFinding[]; status: 'needs_review' };
