# PageSignal Insurance — v0.1.0 developer preview

An opt-in MIT-licensed Node.js 22+ framework for commercial insurance submission engineering. It consumes PageSignal page extraction results and remains outside the existing npm workspace glob. No insurance-specific hosted API or workbench is implied.

## Install from source

```sh
git clone https://github.com/akhi-ninja/page-signal.git
cd page-signal
node --test extensions/insurance/*.test.mjs
npm install ./extensions/insurance
```

For an external application, use an absolute path to the cloned extension. The [public 0.1.0 preview](https://www.npmjs.com/package/@pagesignal/insurance/v/0.1.0) predates the risk intelligence module and TypeScript declarations.

## Module map

| Import suffix | Responsibility |
| --- | --- |
| (root) | Evidence-preserving submission and validation |
| /commercial | Configurable commercial field profiles |
| /domain | Draft account, risk locations, coverage and policy period |
| /acord | ACORD identification |
| /acord-mapping | ACORD field mapping |
| /loss-runs | Loss run processing |
| /enrichment | Enrichment utilities |
| /entity-resolution | Entity resolution utilities |
| /clearance | Submission clearance utilities |
| /vehicle | Vehicle processing |
| /unified | Combined application and loss history review |
| /appetite | Configured line and revenue screening |
| /risk-intelligence | [Business descriptions, operating activities and similar examples](RISK-INTELLIGENCE.md) |

See module source and tests for exact contracts and supported cases.

```js
import { prepareCommercialSubmission } from '@pagesignal/insurance/commercial';
const result = prepareCommercialSubmission({
  id: 'SUB-1', lineOfBusiness: 'commercial-property',
  documents: [{ id: 'doc-1', pages: [{ page: 1, result: {
    fields: [{label:'Named insured',value:'Example LLC',state:'filled',evidence:'Named insured: Example LLC'}]
  }}]}]
});
console.log(result.fields, result.findings);
```

## Architecture and boundaries

Extraction -> evidence adapter -> normalization -> domain records -> customer-owned review and downstream integration. The modules are independently consumable; the customer owns authentication, persistence, workflow, access controls and integration. Evidence is not independently verified. Starter profiles are not complete carrier rules or ACORD schemas. Do not use these draft records for automated binding or pricing. ACORD materials and third-party data require appropriate rights.

## Roadmap

Structured SOV schedules, comprehensive product models, appetite and authority rules, orchestration, insurance REST API, SDKs and workbenches remain future work. Commercial P&C first; personal auto, health and life require separate domain contexts.

See [release notes](RELEASE_NOTES.md), [commercial profiles](COMMERCIAL.md) and [domain contracts](DOMAIN.md).


## Check TypeScript integration

The source package includes an ESM declaration for every public import path. With the repository dependencies installed, run the compile-only consumer from the repository root.

```sh
npx tsc --strict --noEmit --target ES2022 --module NodeNext extensions/insurance/types-consumer.mts
```
