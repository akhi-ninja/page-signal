export interface RiskAccount {
  id: string;
  namedInsured: string;
}

export interface Money {
  /** Nonnegative integer amount in the policy currency's minor units. */
  minorUnits: number;
  currency: string;
}

export interface CommercialRiskInput {
  id: string;
  submissionId: string;
  lineOfBusiness: string;
  account: RiskAccount;
  currency: string;
  effectiveDate: string;
  expirationDate: string;
  locations: readonly { id: string; address: string; insuredValueMinorUnits?: number | null }[];
  coverages: readonly {
    id: string;
    code: string;
    limitMinorUnits: number;
    deductibleMinorUnits: number;
    locationIds?: readonly string[];
  }[];
}

export interface CommercialRiskRecord {
  schemaVersion: '1.0';
  id: string;
  submissionId: string;
  lineOfBusiness: string;
  account: RiskAccount;
  policyPeriod: { effectiveDate: string; expirationDate: string };
  currency: string;
  locations: { id: string; address: string; insuredValue?: Money }[];
  coverages: { id: string; code: string; limit: Money; deductible: Money; locationIds: string[] }[];
  status: 'draft';
}

export function createCommercialRiskRecord(input: CommercialRiskInput): CommercialRiskRecord;
