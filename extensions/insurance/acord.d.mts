export type AcordKind = 'commercial-application' | 'general-liability' | 'business-auto' | 'workers-compensation'
  | 'property' | 'umbrella' | 'commercial-auto-coverage' | 'liability-certificate' | 'property-evidence';

export interface FormRevision {
  formNumber: string;
  revision: string;
}

export type AcordIdentification = {
  page: number;
  candidates: { formNumber: string; revision: string | null; evidence: string }[];
  reviewRequired: true;
} & (
  | { status: 'unidentified' | 'ambiguous'; formNumber: null; revision: null; kind: null }
  | { status: 'unsupported'; formNumber: string; revision: string | null; kind: null }
  | { status: 'revision_unknown'; formNumber: string; revision: null; kind: AcordKind }
  | { status: 'candidate'; formNumber: string; revision: string; kind: AcordKind }
);

export function identifyAcordPages(pages: readonly { page: number; text: string }[]): AcordIdentification[];
export function selectAcordProfile<Profile extends FormRevision>(
  identification: AcordIdentification, profiles: readonly Profile[]
): Profile | null;
