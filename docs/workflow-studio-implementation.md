# Workflow Studio implementation gates

All milestones below are planned unless independently verified. Existing extraction and SDK contracts must remain compatible.

| Milestone | Deliverable | Acceptance gate |
|---|---|---|
| WS05 | React Flow canvas, searchable palette, keyboard controls, property inspector | Pinned dependency and lockfile, production bundle, accessible keyboard editing, graph validation |
| WS06 | Agent, connector, mapping, transform, rules and validation nodes | Typed configuration, server-side allowlisted handlers, synthetic fixtures |
| WS07 | Execution events and output inspector | Correlated node events, cancellation, sanitized failures, no secrets in logs |
| WS08 | Import/export and local persistence | Versioned JSON, size limits, safe parsing, round-trip tests, no credential persistence |
| WS09 | Templates | Validated synthetic examples, editable copies, no live provider calls |
| WS10 | Developer portal | Existing source implementation; verify language examples and browser behavior |
| WS11 | Hosted execution | Verified identity, tenant ownership, quotas, CSRF protection, server-side authorization |
| WS12 | Durable execution and human review | Tenant-scoped checkpoints, idempotency, retries, approval authorization, retention and deletion |
| WS13 | Agent builder | Versioned configuration, bounded model calls, prompt/data isolation, explicit review |
| WS14 | Connector designer | Encrypted credentials, allowlisted destinations, SSRF defenses, response caps, evidence provenance |
| WS15 | Observability | Tenant-scoped run history, redacted events, latency/cost metrics, retention and audit tests |

## Release boundaries

Community synthetic execution remains separate from hosted execution. Never expose arbitrary code execution, raw credentials, or unrestricted network requests through workflow definitions. Real customer data and paid provider execution remain disabled until the relevant security and operational gates pass. Each milestone requires automated tests and browser verification where applicable.
