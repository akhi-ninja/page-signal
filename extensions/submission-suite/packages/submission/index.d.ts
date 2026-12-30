import type { SovRow } from '@pagesignal/sov';

export type CaseKey = 'namedInsured' | 'businessDescription' | 'effectiveDate' | 'mailingAddress' | 'locationCount' | 'totalInsuredValue';
export type LocationKey = 'propertyAddress' | 'building' | 'contents' | 'bi' | 'locationTotal';
export type FieldKey = CaseKey | LocationKey;
export interface PageField {
  key: FieldKey;
  value: string;
  page: number;
  evidence: string;
  location?: string;
}
export interface DocumentText { type: string; fields: PageField[] }
export interface TextDocument extends DocumentText { name: string; pageCount: number; rows?: never }
export interface ScheduleDocument { name: string; type: 'Statement of values'; rows: SovRow[]; fields?: never }
export type SubmissionDocument = TextDocument | ScheduleDocument;
export interface Evidence {
  value: string | number | null;
  evidence: string;
  document?: string;
  page?: number;
  sheet?: string;
  row?: number;
  cell?: string | null;
  location?: string | null;
  calculated?: boolean;
}
export interface ReviewEvent {
  revision: number;
  action: 'files' | 'select' | 'request' | 'reopen' | 'reviewed';
  at: string;
  id?: string;
  reviewer?: string;
  title?: string;
  note?: string;
  documents?: string[];
  index?: number;
  selected?: Evidence;
}
export interface Finding {
  id: string;
  title: string;
  detail: string;
  sources: Evidence[];
  allowed: number[];
  status: 'open' | 'requested' | 'resolved';
  decision?: ReviewEvent & { sources: Evidence[] };
}
export interface MatchedField {
  value: number | string | null;
  sources: Evidence[];
  selected?: number;
  unit?: 'USD cents';
}
export interface ReviewResult {
  fields: Record<CaseKey, MatchedField>;
  locations: Array<{
    location: string;
    document: string;
    sheet: string;
    row: number;
    fields: Record<LocationKey, MatchedField>;
  }>;
  findings: Finding[];
  total: number | null;
  count: number | null;
}

export const maxFiles: number;
export const template: string;
export const labels: Readonly<Record<FieldKey, string>>;
export function money(key: string): boolean;
export function exampleFiles(): File[];
export function parseDocument(pages: string[][]): DocumentText;
export function validateDocuments(documents: readonly SubmissionDocument[]): void;
export function reconcile(documents: readonly SubmissionDocument[]): ReviewResult;
export type PdfReader = (bytes: Uint8Array) => Promise<string[][]>;
export function createPdfReader(pdfjs: { getDocument: typeof import('pdfjs-dist').getDocument }): PdfReader;
export function importDocuments(files: readonly File[], pdfReader?: PdfReader): Promise<SubmissionDocument[]>;
