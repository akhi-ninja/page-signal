import type { Movement } from './inventory.mjs';

export interface TransferRequest {
  id: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  sku: string;
  lotId: string;
  quantity: number;
  movements: readonly Movement[];
}
export type TransferResult =
  | { status: 'insufficient_stock'; available: number; movements: [] }
  | { status: 'proposed'; movements: [Movement & { kind: 'issue' }, Movement & { kind: 'receipt' }] };
export function proposeWarehouseTransfer(input: TransferRequest): TransferResult;

export function allocateLandedCost(input: {
  costMinor: number;
  lines: readonly { id: string; weight: number }[];
}): { schemaVersion: '1.0'; allocations: { id: string; costMinor: number }[]; status: 'proposed' };
