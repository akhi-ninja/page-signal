import test from 'node:test';import assert from 'node:assert/strict';import {createSupplier,prepareInvoice,reconcileProcurement} from './procurement.mjs';
const order={id:'PO1',supplierId:'S1',currency:'USD',lines:[{lineId:'1',quantity:2,unitPriceMinor:100}]};
const receipt={orderId:'PO1',supplierId:'S1',lines:[{lineId:'1',quantity:2}]};
const invoice={orderId:'PO1',supplierId:'S1',currency:'USD',lines:order.lines};
test('matching lines still need review',()=>{assert.deepEqual(reconcileProcurement({order,receipt,invoice}).findings,[]);assert.equal(reconcileProcurement({order,receipt,invoice}).status,'needs_review');});
test('detects quantity, price and currency discrepancies',()=>{const x=reconcileProcurement({order,receipt,invoice:{...invoice,currency:'EUR',lines:[{lineId:'1',quantity:1,unitPriceMinor:200}]}});assert.deepEqual(x.findings.map(f=>f.reason),['currency_mismatch','quantity_mismatch','price_mismatch']);});
test('duplicate lines rejected',()=>assert.throws(()=>reconcileProcurement({order,receipt,invoice:{...invoice,lines:[...invoice.lines,...invoice.lines]}})));
test('supplier and invoice starter contracts',()=>{assert.equal(createSupplier({id:'S1',name:'Synthetic'}).status,'unverified');assert.equal(prepareInvoice([]).findings.length,5);});

test('procurement trims identifiers and currency on all three records', () => {
  const refs = { orderId: ' PO1 ', supplierId: ' S1 ' };
  const result = reconcileProcurement({
    order: { ...order, id: refs.orderId, supplierId: refs.supplierId, currency: ' USD ' },
    receipt: { ...receipt, ...refs },
    invoice: { ...invoice, ...refs, currency: ' USD ' }
  });
  assert.equal(result.orderId, 'PO1');
  assert.deepEqual(result.findings, []);
  assert.equal(result.status, 'needs_review');
});

test('missing or different procurement references remain review findings', () => {
  const result = reconcileProcurement({
    order,
    receipt: { ...receipt, orderId: null, supplierId: ' s1 ' },
    invoice: { ...invoice, orderId: ' PO2 ', supplierId: 1, currency: ' EUR ' }
  });
  assert.deepEqual(result.findings, [
    { kind: 'receipt', reason: 'order_mismatch' },
    { kind: 'receipt', reason: 'supplier_mismatch' },
    { kind: 'invoice', reason: 'order_mismatch' },
    { kind: 'invoice', reason: 'supplier_mismatch' },
    { kind: 'invoice', reason: 'currency_mismatch' }
  ]);
});
