import type { EvidenceDocument, NormalizedDocument } from './index.mjs';

export function createSupplier(input: { id: string; name: string }): {
  schemaVersion: '1.0'; id: string; name: string; status: 'unverified';
};

export type InvoiceKey = 'invoiceNumber' | 'purchaseOrderNumber' | 'supplierName' | 'currency' | 'total';
export function prepareInvoice(documents: readonly EvidenceDocument[]): NormalizedDocument<InvoiceKey>;

export interface ReceiptLine {
  lineId: string;
  quantity: number;
}

export interface PricedLine extends ReceiptLine {
  /** Nonnegative integer in the document currency's minor units. */
  unitPriceMinor: number;
}

export interface ProcurementInput {
  order: { id: string; supplierId: string; currency: string; lines: readonly PricedLine[] };
  receipt: { orderId: string; supplierId: string; lines: readonly ReceiptLine[] };
  invoice: { orderId: string; supplierId: string; currency: string; lines: readonly PricedLine[] };
}

export type ProcurementFinding =
  | { reason: 'empty_order' }
  | { kind: 'receipt' | 'invoice'; reason: 'order_mismatch' | 'supplier_mismatch' }
  | { kind: 'invoice'; reason: 'currency_mismatch' }
  | { lineId: string; reason: 'missing_line' | 'quantity_mismatch' | 'price_mismatch' };

export function reconcileProcurement(input: ProcurementInput): {
  schemaVersion: '1.0'; orderId: string; findings: ProcurementFinding[]; status: 'needs_review';
};
