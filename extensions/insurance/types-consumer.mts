// Compile only. Also copy this file outside the project to check an installed tarball.
import { createSubmission, validateSubmission } from '@pagesignal/insurance';
import { commercialProfile, prepareCommercialSubmission } from '@pagesignal/insurance/commercial';
import { createCommercialRiskRecord } from '@pagesignal/insurance/domain';
import { identifyAcordPages, selectAcordProfile } from '@pagesignal/insurance/acord';
import { mapAcordSubmission } from '@pagesignal/insurance/acord-mapping';
import { reconcileLossRuns } from '@pagesignal/insurance/loss-runs';
import { enrichSynthetic } from '@pagesignal/insurance/enrichment';
import { resolveBusinessCandidates } from '@pagesignal/insurance/entity-resolution';
import { reviewAccountClearance } from '@pagesignal/insurance/clearance';
import { reviewVehicle } from '@pagesignal/insurance/vehicle';
import { analyzeBusiness, reviewBusinessDescription, rankSimilarBusinesses } from '@pagesignal/insurance/risk-intelligence';
import { evaluateAppetite } from '@pagesignal/insurance/appetite';
import { reviewSubmission } from '@pagesignal/insurance/unified';

const form = { formNumber: '125', revision: '2020-01' };
const page = {
  page: 1, text: 'ACORD 125 (2020/01)', confirmedForm: form,
  result: { fields: [{ label: 'Applicant name', value: 'Sample', evidence: 'Applicant name Sample', state: 'filled' }] }
} as const;
const input = { id: 'A', lineOfBusiness: 'commercial-property', documents: [{ id: 'D', pages: [page] }] } as const;
const submission = createSubmission(input);
for (const finding of validateSubmission(submission, ['Applicant name']).findings) {
  if (finding.reason === 'conflict') finding.candidates.map(item => item.documentId);
}
const prepared = prepareCommercialSubmission(input);
const address: string | null = prepared.fields.propertyAddress.value;
const custom = prepareCommercialSubmission(input, {
  version: 'custom', lineOfBusiness: input.lineOfBusiness,
  fields: [{ key: 'brokerCode', aliases: ['Broker code'], required: true }]
});
const code: string | null = custom.fields.brokerCode.value;
const profiles = [{ ...form, version: '1', fields: [{ key: 'namedInsured', aliases: ['Applicant name'] }] }];
for (const identity of identifyAcordPages([page])) {
  if (identity.status === 'candidate') identity.revision.toUpperCase();
  selectAcordProfile(identity, profiles)?.version.toUpperCase();
}
const mapped = mapAcordSubmission(input, profiles);
mapped.fields.namedInsured.sources.map(source => source.mappingVersion);
const risk = createCommercialRiskRecord({
  id: 'R', submissionId: submission.id, lineOfBusiness: input.lineOfBusiness,
  currency: 'USD', effectiveDate: '2027-01-01', expirationDate: '2028-01-01',
  account: { id: 'ABC', namedInsured: 'Sample' }, locations: [{ id: 'L', address: 'A' }],
  coverages: [{ id: 'C', code: 'property', limitMinorUnits: 50000, deductibleMinorUnits: 50, locationIds: ['L'] }]
});
const draft: 'draft' = risk.status;
const lossHistory = { currency: 'USD', rows: [{
  id: 'L', documentId: 'D', page: 2, carrier: 'Test', policyNumber: 'X', claimNumber: 'A',
  currency: 'USD', lossDate: '2025-01-02', valuationDate: '2025-01-03', status: 'open',
  paidMinor: 10, reserveMinor: 5, incurredMinor: 15
}] } as const;
const losses = reconcileLossRuns(lossHistory);
for (const claim of losses.claims) claim.latest?.paidMinor.toFixed();
const review = reviewSubmission({ id: input.id, broker: 'B', application: { input, profiles }, lossHistory });
for (const finding of review.findings) {
  if (finding.module === 'lossHistory' && finding.reason === 'duplicate_snapshot') finding.rowIds.join(',');
  if (finding.module === 'application' && finding.reason === 'confirmation_required') finding.page.toFixed();
}
const enriched = await enrichSynthetic({
  requests: [{ synthetic: true, provider: 'p', field: 'company', subject: 'A' }],
  providers: [{ synthetic: true, id: 'p', lookup: async ({ subject, signal }) => {
    signal.throwIfAborted();
    return { evidence: subject, value: 'Sample' };
  } }]
});
for (const item of enriched.results) {
  if (item.status === 'candidate') item.evidence.trim();
}
const business = { legalName: 'Sample' };
const account = { ...business, id: 'A', source: 'fixture', evidence: 'Sample', submissions: [] };
resolveBusinessCandidates({ submitted: business, candidates: [account] }).matches.map(match => match.signals);
reviewAccountClearance({ synthetic: true, submission: { ...submission, business }, accounts: [account] });
reviewVehicle({ synthetic: true, submitted: { year: 2025 }, record: { source: 'fixture', evidence: '2026', year: 2026 } });
reviewBusinessDescription(prepared).sources.map(source => source.excerpt.trim());
analyzeBusiness('Retail bakery').industries.map(industry => industry.naics);
rankSimilarBusinesses({ model: 'm', vector: [1, 2] }, [{ model: 'm', id: 'r', vector: [1, 1] }]);
evaluateAppetite({ lineOfBusiness: input.lineOfBusiness }, {
  id: 'P', version: '1', allowedLines: [input.lineOfBusiness], maxRevenueMinor: 1000, currency: 'USD'
});

// @ts-expect-error Only supported lines have a built-in commercial profile.
commercialProfile('other');
// @ts-expect-error A property profile has no payroll field.
prepared.fields.annualPayroll;
// @ts-expect-error A custom profile only supplies its declared keys.
custom.fields.namedInsured;
// @ts-expect-error Mapped evidence can be unavailable or disputed.
mapped.fields.namedInsured.value.trim();
// @ts-expect-error Conflicting latest valuations do not select a claim.
losses.claims[0]!.latest.paidMinor;
// @ts-expect-error Real provider lookups are not part of this contract.
enrichSynthetic({ requests: [], providers: [{ synthetic: false, id: 'p', lookup: () => ({ value: 1, evidence: 'x' }) }] });
// @ts-expect-error Clearance requires an explicit synthetic flag.
reviewAccountClearance({ submission: { ...submission, business }, accounts: [] });
// @ts-expect-error References must contain a numeric vector.
rankSimilarBusinesses({ model: 'm', vector: [1] }, [{ id: 'ref', model: 'm', vector: ['wrong'] }]);
