export type VehicleKey = 'make' | 'model' | 'year' | 'bodyClass' | 'gvwr';
export type VehicleValue = string | number | null;
export type Vehicle = { vin?: string | null } & Partial<Record<VehicleKey, VehicleValue>>;

export interface VehicleComparison {
  key: VehicleKey;
  submitted: VehicleValue;
  retrieved: VehicleValue;
  status: 'unavailable' | 'candidate' | 'match' | 'discrepancy';
  source: string;
  evidence: string;
}

export function reviewVehicle(options: {
  synthetic: true;
  submitted: Vehicle;
  record: Vehicle & { source: string; evidence: string };
}): {
  synthetic: true;
  status: 'needs_review';
  vinFormatValid: boolean;
  vinMatches: boolean;
  fields: VehicleComparison[];
  findings: ({ field: 'vin'; reason: 'invalid_or_mismatched_vin' } | { field: VehicleKey; reason: 'discrepancy' })[];
};
