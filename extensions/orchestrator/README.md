# PageSignal Orchestrator

LangGraph-powered server-side document workflows for Node.js 22+. Public developer preview, MIT licensed.

[Documentation](https://www.pagesignal.studio/docs#pagesignal-orchestrator) · [Releases](https://www.pagesignal.studio/releases) · [npm](https://www.npmjs.com/package/@pagesignal/orchestrator)

```bash
npm install @pagesignal/orchestrator
```

Supply your own server extraction adapter and rendered page in this integration example.

```js
import { createPageWorkflow } from '@pagesignal/orchestrator';
const workflow = createPageWorkflow({
  page: { image: jpegDataUrl, text: ocrText },
  extractPage: page => myServerExtractionAdapter(page)
});
const state = await workflow.start({ recursionLimit: 16 });
console.log(state.status, state.result, state.issues);
```

The application supplies rendered JPEG pages, OCR, credentials, authentication, quotas and storage. Default is one model call; a second requires maxCalls: 2 and an explicit reserveAdditional callback returning true. Optional prepareRecheck is caller-owned. Evidence checks are review hints, not proof of accuracy.

For human approval, provide a caller-owned LangGraph checkpointer and requireApproval: true. Use workflowConfig with authenticated tenantId and unique page/document workflow ID; reuse the same configuration and original page on resume. Authorize each resume server-side. Do not run concurrent invocations on the same thread. Checkpoints contain sensitive extracted results; enforce access controls, encryption, retention and deletion. External tracing is blocked unless explicitly authorized. No database is created by this package.

## Migration

Existing core, SDK, framework and Sync consumers need no changes. This preview is opt-in and does not replace the hosted server engine. Self-hosted server operators should follow docs/langgraph.md and docs/document-jobs.md for server configuration and applicable database migrations. Do not enable durable jobs until infrastructure and migrations are ready. No browser imports or provider secrets in client code.

## Experimental specialist graph (development source)
createAgentWorkflow composes injected classification, field extraction, optional table/layout/handwriting stages, validation and optional checkpointed review. Independent enabled stages run concurrently in one graph node. Stage failures preserve successful sibling outputs and add review issues. Supply PageSignal Agents specialists backed by a single per-run model router and atomic tenant quota reservation; stage adapters must honor cancellation and enforce timeouts/output limits. Optional stages are explicitly enabled by the caller, not inferred from untrusted document text. Review acknowledgement preserves issues and does not certify accuracy. Use a unique authorized thread ID per execution, distinct from existing page workflows; authorize resume and reuse the same source page. Checkpoint storage contains sensitive results. No automatic retries, targeted recheck integration, multi-page graph, production activation or new npm release in this change.

## Experimental document-level agent graph
createDocumentAgentWorkflow processes up to 32 rendered pages sequentially, with parallel enabled specialists inside each page graph. Deterministic heading/keyword hints activate table extraction; optional visual stages activate for unknown or image-only pages. These hints can miss tables or handwriting. Pass trusted PageSignal Agents adapters and a single per-document model router shared by every specialist and recheck; the router snapshot reports estimated budget use, not actual billing. The caller must wire all adapters to that router; the graph cannot enforce quotas on arbitrary injected callbacks. Rechecks are limited to two unique targets per document by default (maximum eight), and only literal evidence repairs with unchanged values apply automatically. Changed values remain review proposals. Reconciliation uses caller-assigned document boundaries. This single-use graph has no durable document checkpoint or approval endpoint; page-level checkpoint support remains separate. No hosted activation or publication.

## General-purpose workflow foundation (source preview)

The repository includes `workflow-definition.mjs` and `workflow-execution.mjs` for trusted Node.js handlers and versioned JSON DAGs. These are source-preview modules, not public exports of the published SDK yet.

```js
import {createWorkflowRegistry} from './workflow-definition.mjs';
import {executeWorkflow} from './workflow-execution.mjs';
const registry=createWorkflowRegistry().register('input',{execute:({input})=>input});
const definition={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}}],edges:[]};
const result=await executeWorkflow(definition,registry,{input:{name:'Example'},maxSteps:1});
console.log(result.outputs.start);
```

Single-entry acyclic graphs execute sequentially, with parent outputs keyed by node ID. Limits: 100 nodes, 500 edges, 120-second maximum deadline. Cancellation is cooperative: handlers must honor the signal; stopping the wait does not undo external side effects. Step limits are not model-call or cost quotas. Only register trusted handlers; validate and bound JSON payloads at the application boundary. No hosted API, durable state, conditional branching or parallel execution is included in this preview.
