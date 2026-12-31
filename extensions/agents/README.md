# PageSignal Agents
MIT-licensed, experimental server-side agent infrastructure. Register trusted application-owned functions and execute an explicit bounded plan. No model-generated tool execution. The document adapter checks rendered input and reserves one model call before invoking an injected extraction provider. Pass the adapter as extractPage to the existing PageSignal Orchestrator createPageWorkflow; its existing validation and review nodes remain unchanged. If rechecks are enabled, coordinate both quota hooks with the same application budget. Package release candidate v0.1.0. Install the [published release candidate](https://www.npmjs.com/package/@pagesignal/agents/v/0.1.0) with `npm install @pagesignal/agents@0.1.0`. The stricter field label validation in [PR #163](https://github.com/akhi-ninja/page-signal/pull/163) is available from source only. The hosted Agent Studio uses separate server-side integration; this SDK does not include hosted authentication or a model provider.

Timeouts stop waiting, not arbitrary JavaScript execution: providers must honor AbortSignal. Caller owns authorization, data retention, provider security and quotas. Do not execute untrusted plugins. The registry, conservative heading routing, injected field/table and visual specialists, literal evidence checks, multi-page reconciliation, and targeted rechecks are experimental. Live model integrations, authenticated document boundary detection, quality benchmarks, and production deployment are not included. No accuracy improvement is claimed.

## Experimental routing
createRoutedExtractionAdapter accepts a general extractor, optional specialist callbacks keyed by invoice, purchase-order, bank-statement, loss-run or acord, and a shared reserveModelCall hook. Heading hints are deterministic, untrusted and not final classification. Unknown, ambiguous or image-only pages use the general extractor. Each invocation reserves one call; callbacks must enforce that limit and honor cancellation. Pass the adapter to createPageWorkflow with maxCalls:1 initially. No built-in specialist model or production routing is enabled.

## Field and table specialists
createExtractionSpecialists accepts an injected invoke provider and reserveModelCall hook. The fields and tables methods use separate extraction instructions and validate returned arrays, preserving field evidence and row evidence. Each method reserves one call. The provider must enforce that budget, return parsed JSON, bound response size, enforce deadlines and honor cancellation. Evidence is preserved, not independently verified. These methods are opt-in building blocks, not automatically composed into the existing page workflow.

## Visual and review agents
createVisualAgents provides opt-in layout and handwriting methods with separate provider instructions, bounded normalized region boxes, quota reservation and cooperative cancellation. Coordinates and transcription are model proposals, not verified image measurements. verifyFieldEvidence checks literal transcript containment; validateDocumentOutput checks field states, table dimensions and literal evidence. Neither proves semantic correctness or visual accuracy. Empty transcripts require review for non-null values. No automatic merging of handwriting into extracted fields, signature identification, production routing or live accuracy claims.

## Conservative multi-page reconciliation

`reconcileDocumentPages(pages)` accepts an array of ordered or unordered pages with `pageNumber`, optional caller-assigned `documentId`, source `text`, and an extraction `result` containing `document_type`, `fields`, and `tables`. It processes at most 32 pages by default (hard limit 100), 3,000 fields and 250 tables. Results contain grouped fields with exact-string agreement, page/field provenance, page-anchored tables and structured review issues. No table row merging, currency/unit normalization or automatic conflict resolution occurs.

**Safety:** The caller must supply a trusted `documentId` consistently across pages **only when they belong to the same document**. Without it, pages are isolated and a boundary review issue is raised. A common documentId does not itself prove that the pages belong together. The `literal_match` status only confirms transcript inclusion, not visual truth, semantic equivalence or extraction accuracy. Conflicting/unverified values become `null` in the reconciled field, while their individual source values and evidence remain available for human review. Different `document_type` values are not combined.

```js
import {reconcileDocumentPages} from '@pagesignal/agents';
const summary = reconcileDocumentPages([
 {pageNumber:1, documentId:'application-1', text:page1Text, result:page1Extraction},
 {pageNumber:2, documentId:'application-1', text:page2Text, result:page2Extraction}
]);
if (summary.status === 'needs_review') sendToReview(summary.issues);
```

## Budgeted targeted rechecks

`createTargetedRecheckAgent({invoke,reserveModelCall,timeoutMs})` accepts an injected model adapter. `recheck({page,result,fieldIndex,signal})` skips already literally supported values and deliberately blank/checkbox fields without calling a model. It requests **at most one** quota-reserved provider call for eligible unsupported or illegible fields. A valid exact-match proposal with the **same existing value** can update evidence only. Any proposed change to a value or an illegible field remains a `proposal_requires_review` and **does not modify the original extraction**; invalid evidence is rejected.

```js
import {createTargetedRecheckAgent} from '@pagesignal/agents';
const recheck = createTargetedRecheckAgent({
 invoke: modelProvider,
 reserveModelCall: quota.reserve
});
const review = await recheck({page:renderedPage,result:extraction,fieldIndex:0});
if (review.status === 'proposal_requires_review') queueHumanApproval(review);
```

The provider must enforce its own token/output-size and request budget, honor AbortSignal for cooperative cancellation, and avoid processing sensitive data without tenant authorization and retention controls. The API is **not** wired into hosted extraction and must not be treated as an authorization or approval system. Review proposals must be approved through a separate authenticated audit path.

## Model routing and execution telemetry
Create one createModelRouter per authorized document execution. Configure trusted model adapters and ordered model IDs per agent kind. The first eligible model within the remaining local call and estimated-cost budget is selected; there is no automatic retry after a provider failure. Estimated costs are caller-supplied integer microdollar ceilings, not measured billing. Reservations are conservative and not refunded on failure or denial. External reserve must atomically enforce shared tenant quotas. When composing specialists, use their reservation hook for stage admission and the router reserve hook for actual model quota, avoiding double charging. The router invoke method can be supplied as the specialist provider. Telemetry emits only agent kind, configured model ID, elapsed milliseconds, estimated cost and completion/failure; configure non-sensitive model IDs. Events are best effort, not an audit log, and a non-cooperative provider may delay or prevent completion events after timeout. No built-in live model prices, automatic quality-based selection or token accounting.
