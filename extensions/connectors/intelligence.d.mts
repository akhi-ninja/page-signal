import type { FieldValue } from './index.mjs';

export type FieldType = 'string' | 'number' | 'boolean';
export interface SchemaField {
  key: string;
  type: FieldType;
  description: string;
  required: boolean;
}
export interface Schema {
  id: string;
  version: number;
  fields: readonly SchemaField[];
}
export interface RecordIssue {
  field: string;
  reason: 'missing' | 'type_mismatch';
}
export interface FieldCandidate {
  field: string;
  value: FieldValue;
  source: string;
  evidence: string;
}
export type Reconciliation = {
  field: string;
  requiresReview: true;
  eligible: FieldCandidate[];
  excludedCount: number;
} & (
  | { status: 'unresolved'; recommended: null }
  | { status: 'candidate' | 'conflict'; recommended: FieldCandidate }
);
export type RuleCondition =
  | { field: string; op: 'missing' }
  | { field: string; op: 'eq'; value: FieldValue }
  | { field: string; op: 'gt' | 'lt'; value: number };
export type RuleAction = 'refer' | 'request_information' | 'flag';
export interface Rule {
  id: string;
  all: readonly RuleCondition[];
  action: RuleAction;
}
export interface RuleOutcome {
  id: string;
  matched: boolean;
  action: RuleAction;
  checks: boolean[];
}
export function defineSchema(schema: Schema): Schema;
export function validateRecord(schema: Schema, record: Record<string, unknown>): RecordIssue[];
export function reconcileField(input: {
  field: Pick<SchemaField, 'key' | 'type'>;
  candidates: readonly FieldCandidate[];
  sourcePriority: readonly string[];
}): Reconciliation;
export function evaluateRules(input: {
  schema: Schema;
  record: Record<string, unknown>;
  rules: readonly Rule[];
}): RuleOutcome[];
