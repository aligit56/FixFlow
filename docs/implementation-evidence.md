# FixFlow — Implementation Evidence

**Course:** CS-301 Full Stack Web Development — Assignment 2  
**Student:** Muhammad Ali · **Roll Number:** 241896  
**Verification date:** 2026-11-20

## Live API Verification

The NestJS development server is running at `http://localhost:3000/api`.

| Check | Observed result |
|---|---|
| `GET /api/health` | HTTP 200; `success: true`; `data.status: "ok"`; response `requestId` matches `X-Request-Id` |
| `GET /api/requests/2` as the owning requester | HTTP 200; status `ASSIGNED`; one assignment record; two status-history events |
| Assignment detail | The exposed record includes its request ID, technician ID, dispatcher ID, and assignment timestamp |

Successful JSON response shape:

```json
{
  "success": true,
  "data": { "status": "ok" },
  "requestId": "<request-id>"
}
```

Representative data is seeded at startup: five requests cover `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, and `CLOSED`, with chronological status history, assignment records, and sample feedback for the closed request.

## Automated Evidence

| Verification | Result | Evidence |
|---|---|---|
| TypeScript/Nest build | Passed | `npm run build` |
| Jest/Supertest | 168 tests passed across 6 suites | `npm test` |
| Postman/Newman on isolated PostgreSQL test database | 66 requests; 100 assertions; 0 failures | `npm run test:postman -- --env-var "baseUrl=http://localhost:3001/api"` |
| Replaceable storage token | Tested using an overridden `FIXFLOW_STORE` fake with `CategoriesService` | `test/app.spec.ts` |
| Transaction rollback and concurrent capacity checks | Covered by storage and workflow integration tests | `test/app.spec.ts`, `test/dispatch-workflow.spec.ts`, `test/requests-and-categories.spec.ts` |
| Lifecycle ordering and error behavior | Exact stage traces verified for 200, 401, 400, and 403 | `test/lifecycle-and-security.spec.ts` |

## Submission Note

The previously prepared `241896.zip` predates this PostgreSQL integration and must be rebuilt only after the configured database has been verified.

## PostgreSQL Integration Work

The runtime storage provider now uses PostgreSQL, with a versioned schema migration and transactional writes. Because the Assignment 2 schema was not available in the workspace, the initial migration maps the existing FixFlow domain models.

| Live PostgreSQL check | Result |
|---|---|
| Initial migration | Created all eight tables in the local `fixflow` database |
| Seeded records | 6 users, 4 categories, 5 requests, 15 status-history entries, 4 assignments, 1 feedback |
| Persistence | Counts remained unchanged after restarting the API |
| API smoke test | Health returned `ok`; demo requester login succeeded; authenticated category list returned 4 categories |
| Jest regression suite | 168 tests passed; the suite intentionally uses the in-memory provider |

The only schema-specific follow-up is comparing this inferred schema with the original Assignment 2 SQL/schema, if it becomes available.
