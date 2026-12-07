# Enterprise orchestration preview

Exact normalized entity matching returns candidates, never verified identities. Nested rules support all/any with unknown propagation and bounded traversal. Workflow transitions are pure functions with revision increments and audit records. The caller must enforce actor authorization, approval policies, event uniqueness, optimistic concurrency and durable atomic persistence. No scheduler, execution engine, tamper-proof log or automatic approvals. Run `node --test platform/enterprise/*.test.mjs`.
