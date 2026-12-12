# Risk intelligence for commercial submissions

Use the risk intelligence preview to turn a short English description into questions for a broker. A retail bakery with customer pickup and a bakery with a delivery route can have the same industry candidate but different operations. A delivery mention prompts a question about who delivers. It does not establish vehicle ownership.

## Try the comparison

Run `python3 -m http.server 8000 --directory web` from the repository root. Open [the comparison](http://localhost:8000/insurance/risk-intelligence.html) and choose a fictional example. Edit either side, select a phrase to locate the supporting words, then export the current comparison as JSON. The file includes both descriptions. Use fictional data only.

The [enterprise demo](http://localhost:8000/insurance/enterprise.html) also reviews the business description under Evidence and validation. Try replacing the generic wholesale description with “Fresh fish wholesaler with cold storage and daily deliveries in refrigerated trucks.” Conflicting values must be resolved first. Analysis is local. Existing optional AI features have separate consent requirements.

## Use the package

Install from repository source as described in the [insurance guide](README.md). This additive subpath requires no database, model, API key or dependency. Existing imports, appetite results, acknowledgement gates and proposed handoff fields stay unchanged.

```js
import { analyzeBusiness, reviewBusinessDescription, rankSimilarBusinesses }
  from '@pagesignal/insurance/risk-intelligence';

const review = analyzeBusiness('Retail bakery delivering with company-owned vans.');
console.log(review.activities.map(a => a.label));
// ['Delivery operations', 'Vehicle use']
console.log(review.similar[0].id); // bakery-route
```

- `analyzeBusiness(description)` accepts at most 2,000 UTF-16 code units. Evidence offsets use zero-based, end-exclusive JavaScript string positions. The result always requires review. An empty description, no recognized industry, or multiple candidates has an explicit reason. Unsupported activities may go undetected.
- `reviewBusinessDescription(prepared)` consumes the output of `prepareCommercialSubmission`. It returns page references and excerpts for the resolved field. Missing evidence, conflicting values or overlong descriptions withhold suggestions. Offsets refer to the resolved field value within PageSignal, not to PDF coordinates. Excerpts require independent review.
- `industries` and `activities` contain matched phrases and questions. `qualified` preserves potentially negative, speculative or conflicting mentions and excludes those concepts from matching. The English clause heuristics can miss negation or qualify unrelated words. Verify the wording before use.
- `similar` lists at most three fictional examples with positive cosine similarity. There are eight industry and eleven activity dimensions. Each matched industry contributes 2 and each activity contributes 1, once per concept. The remaining dimensions are zero. The score measures overlap only. A value of 1 can occur for entirely different descriptions. No carrier or loss data is used.

## Use customer embeddings

For semantic retrieval, supply query and reference vectors from the same embedding model and revision. These short vectors illustrate the interface only.

```js
const model = 'example-v1';
const hits = rankSimilarBusinesses({ model, vector: [1, 0] }, [
  { id: 'route', model, vector: [1, 0.1] },
  { id: 'counter', model, vector: [0.3, 1] }
], 2);
console.log(hits.map(hit => hit.id)); // ['route', 'counter']
```

The function compares only the supplied references in memory. It accepts finite nonzero arrays of equal length (1–4,096 dimensions), up to 10,000 unique reference IDs, and a limit of 1–20 (default 3). It returns positive cosine matches sorted by similarity then ID. Only ID and similarity are returned. The caller must authorize and isolate the reference set for each tenant before calling. No embeddings are generated or stored here. The default comparison uses concept vectors, without a trained language model or vector database.

## Scope and validation

The starter candidates use the [U.S. Census Bureau 2022 NAICS manual](https://www.census.gov/naics/reference_files_tools/2022_NAICS_Manual.pdf) and [OSHA 1987 SIC manual](https://www.osha.gov/data/sic-manual). They are independent suggestions, not a complete crosswalk. Verify the establishment’s primary activity and the exclusions for each code. For example, NAICS 311811 depends on preparation and sale details that the phrase “retail bakery” alone cannot establish.

This preview makes no underwriting, pricing, placement or coverage decisions. Before comparing models, evaluate on held-out, appropriately authorized descriptions with independently reviewed industry codes, annotated operations, negations and evidence spans. Track code precision, recall, abstention and retrieval quality separately. Carrier quote prediction would require separately evaluated quote and decline outcomes.

Run `node --test extensions/insurance/*.test.mjs web/insurance/*.test.mjs` and, with root dependencies installed, `node --test test/risk-comparison-ui.test.mjs`. Keep the two risk modules in `web/insurance/engine` identical to the package. The browser parity test checks both copies.
