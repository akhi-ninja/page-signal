# PageSignal retail — experimental developer preview

Normalize purchase order and invoice headers, reconcile line items, summarize inventory movements and propose warehouse transfers. GTIN validation checks the format and check digit. Ownership and registration require independent verification.

Standalone MIT package outside existing workspace glob. The [public 0.1.0 preview](https://www.npmjs.com/package/@pagesignal/retail/v/0.1.0) predates the TypeScript declarations. Run `node --test extensions/retail/*.test.mjs` from repository root. Input documents use `[{id,pages:[{page,result:{fields:[{label,value,state,evidence}]}}]}]`. Normalization preserves source excerpts and flags missing or conflicting fields. Evidence is not independently verified. The caller owns access control, persistence and review. The local evidence helper is deliberately duplicated for independent packaging until shared contracts are reviewed.


## Check TypeScript integration

The source package includes an ESM declaration for every public import path. With the repository dependencies installed, run the compile-only consumer from the repository root.

```sh
npx tsc --strict --noEmit --target ES2022 --module NodeNext extensions/retail/types-consumer.mts
```
