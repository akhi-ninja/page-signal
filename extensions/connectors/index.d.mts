export type FieldValue = string | number | boolean;
export interface SyntheticInput {
  synthetic: true;
  [key: string]: unknown;
}
export interface ConnectorField {
  key: string;
  value: FieldValue;
  evidence: string;
}
export interface ConnectorInfo { id: string; name: string; category: string }
export interface ConnectorDefinition extends ConnectorInfo {
  synthetic: true;
  execute: (input: SyntheticInput, signal: AbortSignal) =>
    { fields: readonly ConnectorField[] } | PromiseLike<{ fields: readonly ConnectorField[] }>;
}
interface ResultBase {
  connectorId: string;
  synthetic: true;
  requiresReview: true;
}
export interface CandidateResult extends ResultBase {
  status: 'candidate';
  fields: (ConnectorField & { source: string })[];
}
export interface UnavailableResult extends ResultBase {
  status: 'unavailable';
  fields: [];
}
export type ConnectorResult = CandidateResult | UnavailableResult;
export interface ConnectorHub {
  readonly list: () => (ConnectorInfo & { mode: 'synthetic' })[];
  readonly test: (id: string, input: SyntheticInput) => Promise<ConnectorResult>;
}
export type MappedField =
  | (ConnectorField & { source: string; canonicalKey: string; status: 'candidate' })
  | { canonicalKey: string; status: 'missing' };
export function createConnectorHub(definitions: readonly ConnectorDefinition[]): ConnectorHub;
export function mapConnectorFields(
  result: CandidateResult,
  mappings: readonly { source: string; target: string }[]
): MappedField[];
