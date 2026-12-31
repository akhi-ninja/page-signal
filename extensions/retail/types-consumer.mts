// Compile only. Also copy this file outside the project to check an installed tarball.
import { createProduct, preparePurchaseOrder } from '@pagesignal/retail';
import { createSupplier, prepareInvoice, reconcileProcurement } from '@pagesignal/retail/procurement';
import { allocateFEFO, convertToBaseUnits, createLot, createWarehouse, summarizeInventory, type Movement } from '@pagesignal/retail/inventory';
import { allocateLandedCost, proposeWarehouseTransfer } from '@pagesignal/retail/logistics';

const docs = [{ id: 'd', pages: [{ page: 1, result: { fields: [
  { label: 'PO number', state: 'filled', value: 'PO-1', evidence: 'PO number PO-1' }
] } }] }] as const;
const orderNumber: string | null = preparePurchaseOrder(docs).fields.purchaseOrderNumber.value;
const invoiceTotal: string | null = prepareInvoice(docs).fields.total.value;
const product = createProduct({ sku: 'sku', name: 'Sample', gtin: '00012345600012' });
const identifier: string = product.gtin;
const supplierId = createSupplier({ id: 'supp', name: 'Sample Supplier' }).id;
const lines = [{ lineId: 'L', quantity: 2, unitPriceMinor: 50 }];
const receipt = { orderId: 'PO', supplierId, lines: [{ lineId: 'L', quantity: 2 }] };
const order = { id: 'PO', supplierId, currency: 'USD', lines };
const invoice = { ...receipt, currency: 'USD', lines };
for (const finding of reconcileProcurement({ order, receipt, invoice }).findings) {
  if (finding.reason === 'price_mismatch') finding.lineId.toUpperCase();
  if (finding.reason === 'currency_mismatch') {
    const source: 'invoice' = finding.kind;
  }
}
const warehouse = createWarehouse({ id: 'A', name: 'Sample' });
const lot = createLot({ id: 'lot', sku: product.sku, expirationDate: '2027-01-01' });
const quantity = convertToBaseUnits(2, 6);
const movements: Movement[] = [{ id: 'receipt', kind: 'receipt', warehouseId: warehouse.id, sku: lot.sku, lotId: lot.id, quantity }];
const plan = allocateFEFO([{ ...lot, quantity }], 1, '2026-12-01');
const transfer = proposeWarehouseTransfer({
  id: 'move', fromWarehouseId: warehouse.id, toWarehouseId: 'B', sku: lot.sku, lotId: lot.id, quantity, movements
});
if (transfer.status === 'proposed') {
  const debit: 'issue' = transfer.movements[0].kind;
  summarizeInventory([...movements, ...transfer.movements]);
} else {
  transfer.available.toFixed();
}
allocateLandedCost({ costMinor: 10, lines: [{ id: 'L', weight: 2 }] });

// @ts-expect-error GTINs must preserve leading zeros.
createProduct({ sku: 'sku', name: 'Sample', gtin: 123 });
// @ts-expect-error An extracted value can be null until reviewed.
prepareInvoice(docs).fields.total.value.trim();
// @ts-expect-error The invoice needs unit prices even though the receipt does not.
reconcileProcurement({ order, receipt, invoice: { ...receipt, currency: 'USD' } });
// @ts-expect-error Transfers consist of an issue and receipt, not a third movement kind.
summarizeInventory([{ ...movements[0]!, kind: 'transfer' }]);
// @ts-expect-error Expiration dates are required when allocating stock.
allocateFEFO([{ id: 'A', quantity: 1 }], 1, '2026-01-01');
// @ts-expect-error A proposal can have insufficient stock. Check status before reading the pair.
transfer.movements[0].kind;
// @ts-expect-error Costs use integer minor units.
allocateLandedCost({ costMinor: '10', lines: [] });
