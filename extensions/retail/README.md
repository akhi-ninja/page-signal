# PageSignal retail — experimental developer preview

Purchase order header normalization and product identifiers with GTIN check-digit validation. No line-item matching, inventory ledger, pricing, EDI or ERP integration yet. GTIN validation does not verify ownership or registration.

Standalone MIT package outside existing workspace glob. Install from local source; registry publication is not confirmed. Run `node --test extensions/retail/*.test.mjs` from repository root. Input documents use `[{id,pages:[{page,result:{fields:[{label,value,state,evidence}]}}]}]`. Normalization preserves source excerpts and flags missing or conflicting fields. Evidence is not independently verified. The caller owns access control, persistence and review. The local evidence helper is deliberately duplicated for independent packaging until shared contracts are reviewed.
