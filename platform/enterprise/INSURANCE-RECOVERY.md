# Insurance workflow recovery reference

The insurance recovery browser lab uses an in-memory repository. The server-side PostgreSQL repository implements the same workflow service contract and persists state, events and outbox records atomically.

## Verify persistence

Use a dedicated disposable PostgreSQL database, never production. Install repository dependencies with npm ci --ignore-scripts and set ENTERPRISE_TEST_DATABASE_URL to the test database connection string. Run:

```sh
node --test platform/enterprise/insurance-recovery.integration.mjs
```

The test applies the existing workflow schema, starts a fictional submission, records validation and a synthetic delivery failure, closes the connection pool, creates a fresh pool and service, recovers revision 2, retries, verifies idempotent replay, rejects stale revisions and unauthorized actors, checks tenant isolation, and verifies three audit and outbox records. It cleans up its own tenant rows. Existing enterprise PostgreSQL CI discovers this test automatically.

This demonstrates persistence across connection/service recreation, not a database crash or real insurer delivery. The browser demo remains in-memory. Production deployment requires an authenticated tenant-aware service, migration ownership, retention, monitoring, and configured outbox delivery. No database credentials belong in browser code.
