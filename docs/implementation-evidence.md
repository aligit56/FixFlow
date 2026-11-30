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
| Jest/Supertest | 167 tests passed across 6 suites | `npm test` |
| Postman/Newman | 65 requests; 100 assertions; 0 failures | `npm run test:postman` |
| Replaceable storage token | Tested using an overridden `FIXFLOW_STORE` fake with `CategoriesService` | `test/app.spec.ts` |
| Transaction rollback and concurrent capacity checks | Covered by storage and workflow integration tests | `test/app.spec.ts`, `test/dispatch-workflow.spec.ts`, `test/requests-and-categories.spec.ts` |
| Lifecycle ordering and error behavior | Exact stage traces verified for 200, 401, 400, and 403 | `test/lifecycle-and-security.spec.ts` |

## Submission Note

All source, documentation, Postman collection, 2-page architecture & lifecycle explanation, and `241896.zip` submission package are finalized and verified.
