export interface Worksheet {
  name: string;
  rows: Array<{ row: number; cells: string[] }>;
}
export type ValueColumn = 'building' | 'contents' | 'bi' | 'total';
export type ScheduleColumn = ValueColumn | 'address' | 'location';
/** Monetary fields are integer USD cents. Null is distinct from zero. */
export interface SovRow extends Record<ValueColumn, number | null> {
  sheet: string;
  row: number;
  location: string;
  address: string;
  columns: Record<ScheduleColumn, string | null>;
  raw: Record<ScheduleColumn, string>;
}
export function parseCents(text: string): number;
export function parseSov(sheets: Worksheet[]): SovRow[];
export function readSpreadsheet(bytes: Uint8Array, filename: string): Promise<Worksheet[]>;
export function readSov(bytes: Uint8Array, filename: string): Promise<SovRow[]>;
