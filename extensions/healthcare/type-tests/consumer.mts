import { createPatientReference, preparePatientIntake } from '@pagesignal/healthcare';
import { classifyHealthcareDocument, createProviderReference, toPatientResource } from '@pagesignal/healthcare/administrative';
import { createCoverageReference, createEligibilityRequest, toOrganizationResource } from '@pagesignal/healthcare/coverage';
import { createClaimDraft, createPriorAuthorizationDraft } from '@pagesignal/healthcare/claims';
import { toClaimResource, toCoverageResource } from '@pagesignal/healthcare/fhir';

const result = { document_title: 'Referral', fields: [{ label: 'MRN', state: 'filled', value: 'P' }] };
const intake = preparePatientIntake([{ id: 'sample', pages: [{ page: 1, result }] }]);
const excerpt: string | null | undefined = intake.fields.patientId.sources[0]?.excerpt;
const status: 'needs_review' = classifyHealthcareDocument(result).status;
const identifier = { identifierSystem: 'urn:synthetic', identifierValue: 'P' };
const patient = createPatientReference({ id: 'P', ...identifier });
const id: string = toPatientResource(patient).identifier[0].value;
const provider = createProviderReference({ id: 'V', name: 'Sample' });
const payer = toOrganizationResource({ ...identifier, name: 'Sample payer' });
const ids = { id: 'C', patientId: id, providerId: provider.id, payerId: payer.identifier[0].value };
const serviceDate = '2026-01-01';
const coverage = createCoverageReference({ ...ids, memberId: 'P', start: serviceDate });
const eligibility: 'not_submitted' = createEligibilityRequest({ id: 'E', coverage, serviceDate }).status;
const beneficiary: `Patient/${string}` = toCoverageResource(coverage).beneficiary.reference;
const line = { id: '1', serviceDate, codeSystem: 'urn:test', code: 'S', amountMinor: 100 };
const draft = createClaimDraft({ ...ids, currency: 'USD', lines: [line] });
const authorization = createPriorAuthorizationDraft({ ...ids, serviceCode: 'S', serviceDate, codeSystem: 'urn:test' });
const coding = { system: 'urn:test', code: 'S' };
const mapping = { claimType: coding, priority: coding, minorUnitDigits: 2 } as const;
const total: number = toClaimResource(draft, mapping).total.value;

// @ts-expect-error missing or conflicting values are nullable
const name: string = intake.fields.patientName.value;
// @ts-expect-error amountMinor is numeric
createClaimDraft({ ...ids, currency: 'USD', lines: [{ ...line, amountMinor: '100' }] });
// @ts-expect-error provider and patient references differ
toPatientResource(provider);
// @ts-expect-error an authorization is not a claim
toClaimResource(authorization, mapping);
// @ts-expect-error unsupported minor unit precision
toClaimResource(draft, { ...mapping, minorUnitDigits: 4 });
// @ts-expect-error the SDK only produces an unverified coverage reference
toCoverageResource({ ...coverage, status: 'active' });
