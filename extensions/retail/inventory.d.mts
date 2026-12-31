export function createWarehouse(input: { id: string; name: string }): { schemaVersion: '1.0'; id: string; name: string };

export interface Lot {
  id: string;
  sku: string;
  expirationDate?: string;
}
export function createLot(input: Lot & { expirationDate: string }): Lot & { schemaVersion: '1.0'; expirationDate: string };
export function createLot(input: Lot): Lot & { schemaVersion: '1.0' };
export function convertToBaseUnits(quantity: number, unitsPerPack: number): number;

export interface InventoryBalance {
  warehouseId: string;
  sku: string;
  lotId: string;
  quantity: number;
}

export interface Movement extends InventoryBalance {
  id: string;
  kind: 'receipt' | 'issue';
}
export function summarizeInventory(movements: readonly Movement[]): InventoryBalance[];

/** Expiration dates and the cutoff are calendar dates in YYYY-MM-DD format. */
export function allocateFEFO(
  lots: readonly { id: string; expirationDate: string; quantity: number }[],
  quantity: number,
  asOf: string
): { allocations: { lotId: string; quantity: number }[]; unallocated: number; status: 'proposed' };
