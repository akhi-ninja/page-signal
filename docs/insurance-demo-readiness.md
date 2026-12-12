# Enterprise insurance demonstration readiness

## 30-minute partner walkthrough

- 0–3 min: Open-source modular architecture; complementary to existing carrier systems.
- 3–8 min: Open /insurance/demo.html and show conflicting applicant values and human review.
- 8–15 min: Open /insurance/enterprise.html, load fictional PDF, inspect page evidence, optionally run authenticated AI if configured. Switch connector scenario to conflict, restore complete, acknowledge review and export local JSON.
- 15–20 min: Open /insurance/risk-intelligence.html and compare bakery pickup with deliveries. Select the vehicle evidence, then change the wording to “No vehicles” and check the review prompt. Explain that similarity uses fictional cases and does not predict quotes. Open /insurance/technical.html and execute deterministic scenarios. Explain AI candidates versus deterministic validation and evidence.
- 20–25 min: On a separately configured private reference service, open /operations, create a workflow, validate, simulate failure, recover by instance ID, retry and inspect audit/outbox. If unavailable, use /insurance/recovery.html and explicitly label it in-memory.
- 25–30 min: Discuss proposed PolicyCenter adapter, pilot scope and measurable review outcomes. No certified integration or existing carrier deployment claimed.

## Release gate (record actual results before presenting)

- Enterprise extension checks including browser-module regression tests and PostgreSQL integration tests pass.
- Hosted routes return 200 and load their module dependencies.
- Browser desktop and mobile: verify navigation, keyboard focus, PDF sample, evidence, conflict gate, acknowledgement, export, agent consent, stale export prevention.
- Authenticated AI: verify feature flag, verified sign-in, quota, actual provider response and failure handling. Use fictional data.
- Private service: dedicated demo database only; apply workflow-v1, outbox-v2 and operator-audit-v1 SQL migrations. Configure fixed principal and scoped token as documented in reference-apps/enterprise-service/README.md. Verify read-only token cannot dispatch; verify recovery, replay and operator audit. Never expose service token in public website.
- Record deployment commit, test results, browser/device, known limitations and fallback plan. Do not call the preview production-ready without verification.

## Boundaries

The public demo uses synthetic connector responses and a proposed handoff schema. PDF text extraction is not OCR. Private outbox delivery is simulated, not external transport. Operator audit is not tamper-proof and is separate from delivery transactions. No underwriting approval, binding, actual Guidewire API integration or new npm publication is implied.
