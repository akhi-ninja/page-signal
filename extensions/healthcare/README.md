# PageSignal healthcare — experimental developer preview

Administrative patient intake and unverified patient references. No clinical decisions, FHIR conformance, PHI redaction, HIPAA compliance guarantee or eligibility verification. Use synthetic data for tests; deployment must provide appropriate privacy and security controls.

Standalone MIT package outside existing workspace glob. Install from local source; registry publication is not confirmed. Run `node --test extensions/healthcare/*.test.mjs` from repository root. Input documents use `[{id,pages:[{page,result:{fields:[{label,value,state,evidence}]}}]}]`. Normalization preserves source excerpts and flags missing or conflicting fields. Evidence is not independently verified. The caller owns access control, persistence and review. The local evidence helper is deliberately duplicated for independent packaging until shared contracts are reviewed.
