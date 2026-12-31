# PageSignal healthcare — experimental developer preview

Administrative patient intake and unverified patient references. No clinical decisions, FHIR conformance, PHI redaction, HIPAA compliance guarantee or eligibility verification. Use synthetic data for tests; deployment must provide appropriate privacy and security controls.

Install with `npm install @pagesignal/healthcare@preview` on Node.js 22+. The root and the `/administrative`, `/claims`, `/coverage` and `/fhir` entry points include TypeScript declarations. For a local checkout with the root dev dependencies installed, run `npm test` and `npm run test:types` in this directory.

Input documents use `[{id,pages:[{page,result:{fields:[{label,value,state,evidence}]}}]}]`. Normalization preserves source excerpts and flags missing or conflicting fields. Evidence is not independently verified. The caller owns access control, persistence and review. The local evidence helper is deliberately duplicated for independent packaging until shared contracts are reviewed.
