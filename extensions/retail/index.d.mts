export interface DocumentField {
  label: string;
  state: 'filled' | 'blank' | 'checked' | 'unchecked' | 'illegible';
  value: string | null;
  evidence?: string | null;
  section?: string | null;
}

export interface EvidenceDocument {
  id: string;
  pages: readonly { page: number; result: { fields: readonly DocumentField[] } }[];
}

export interface FieldSource {
  documentId: string;
  page: number;
  label: string;
  value: string;
  excerpt: string | null;
}

export interface NormalizedDocument<Key extends string> {
  schemaVersion: '1.0';
  fields: Record<Key, { value: string | null; sources: FieldSource[] }>;
  findings: { key: Key; reason: 'conflict' | 'missing' | 'missing_evidence' }[];
  status: 'needs_review';
}

export type PurchaseOrderKey = 'purchaseOrderNumber' | 'supplierName' | 'orderDate' | 'currency';
export function preparePurchaseOrder(documents: readonly EvidenceDocument[]): NormalizedDocument<PurchaseOrderKey>;

export interface ProductInput {
  sku: string;
  name: string;
  /** A string preserves leading zeros in the identifier. */
  gtin?: string;
}
export function createProduct(input: ProductInput & { gtin: string }): ProductInput & { schemaVersion: '1.0'; gtin: string };
export function createProduct(input: ProductInput): ProductInput & { schemaVersion: '1.0' };
