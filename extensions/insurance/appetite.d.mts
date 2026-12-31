export interface AppetiteProfile {
  id: string;
  version: string;
  allowedLines: readonly string[];
  maxRevenueMinor: number;
  currency: string;
}

export interface RiskInput {
  lineOfBusiness?: string | null;
  revenueMinor?: number | null;
  currency?: string | null;
  businessDescription?: string | null;
}

export function evaluateAppetite(risk: RiskInput, profile: AppetiteProfile): {
  schemaVersion: '1.0';
  profileId: string;
  profileVersion: string;
  outcome: 'outside_appetite' | 'unknown' | 'candidate';
  findings: { reason: 'missing_line' | 'line_outside_appetite' | 'unknown_comparable_revenue' | 'revenue_outside_appetite' }[];
  status: 'needs_review';
};
