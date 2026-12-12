# FixFlow — Architecture & Request Lifecycle Explanation

**Student:** Muhammad Ali (`241896`) · **Course:** CS-301 Full Stack Web Development (Fall 2026)  
**Institution:** Air University Islamabad · **Stack:** NestJS 11 LTS + TypeScript 5.7

---

## 1. Modular Architecture & Dependency Injection (`FIXFLOW_STORE`)

FixFlow follows NestJS separation of concerns across `AppModule`, `StorageModule` (`@Global()`), `AuthModule`, `UsersModule`, `CategoriesModule`, `RequestsModule`, `ReportsModule`, `HealthModule`, and `LifecycleModule`:

- **Controllers** (`*.controller.ts`) handle HTTP routing, status codes (`201` creates, `200` reads/actions), `@UseGuards(...)`, and `ParseIntPipe` route parameter validation.
- **Services** (`*.service.ts`) hold all business rules, state-machine checks, capacity limits (`5` active requests/requester, `3` active jobs/technician), and record ownership via `AuthorizationService`. Services never store request-specific state in mutable singleton fields.
- **Storage Abstraction (`FIXFLOW_STORE`):** `StorageModule` binds the `FIXFLOW_STORE` injection token to `PostgresStore` at runtime and to `InMemoryStore` in Jest. Both implement the same sync/async-compatible `IFixFlowStore` contract, and services await all storage operations. Swapping the provider with a fake in `test/app.spec.ts` still exercises business logic without changing it.
- **Relational schema:** `database/migrations/001_initial_schema.sql` creates users, supported technician categories, categories, service requests, status history, assignment records, and feedback with foreign keys, uniqueness rules, checks, and query indexes. The versioned migration is applied transactionally at application startup.

---

## 2. Authentication, Authorization & Concurrency Strategy

- **JWT & RBAC:** `AuthModule` and `JwtStrategy` require `JWT_SECRET` from `ConfigService` (failing fast at startup if missing/blank). Passwords are hashed with `bcrypt` (10 rounds, never trimmed or exposed). `@Roles(...)` + `RolesGuard` enforce role permissions (`REQUESTER`, `TECHNICIAN`, `DISPATCHER`), while `AuthorizationService` enforces record ownership and technician assignment before revealing state-specific details (returning `403` for existing unauthorized records, `404` when missing).
- **Concurrency & Atomic Transactions:** `PostgresStore.runInTransaction()` runs all participating queries on one PostgreSQL client, under a transaction-scoped advisory lock shared across API instances. Success commits; any thrown error rolls back request changes and their audit records. Jest continues to test the in-memory provider's mutex and rollback implementation.

---

## 3. NestJS Request Lifecycle & Observed Evidence (`GET /api/lifecycle/instrumented/:id`)

Global binding order: `RequestLoggingMiddleware` (all routes) → `JwtAuthGuard` + `RolesGuard` (route guards) → `TransformInterceptor` (`APP_INTERCEPTOR`) → `InstrumentedParseIntPipe` (param pipe) → `LifecycleController` → `RequestsService.findOne`.

| Scenario | HTTP | Observed Stage Sequence (Correlated by `X-Request-Id`) | Skipped Stages |
|---|---|---|---|
| **1. Success** | `200` | `middleware` → `auth_guard` → `roles_guard` → `interceptor_entry` → `pipe` → `controller` → `service` → `interceptor_response` → `response_finish` | None |
| **2. Auth Failure** | `401` | `middleware` → `auth_guard_reject` → `response_finish` | `roles_guard`, `interceptor_entry`, `pipe`, `controller`, `service`, `interceptor_response` |
| **3. Validation Failure** | `400` | `middleware` → `auth_guard` → `roles_guard` → `interceptor_entry` → `pipe_reject` → `interceptor_error` → `response_finish` | `controller`, `service`, `interceptor_response` |
| **4. Ownership Rejection** | `403` | `middleware` → `auth_guard` → `roles_guard` → `interceptor_entry` → `pipe` → `controller` → `service` (`ForbiddenException`) → `interceptor_error` → `response_finish` | `interceptor_response` |

`RequestLoggingMiddleware` generates a fresh `UUID` per request (`X-Request-Id`) and logs `[METHOD] /sanitized/path STATUS - durationms` on `finish` without query parameters, passwords, or tokens. `TransformInterceptor` wraps only successful JSON responses as `{ success: true, data, requestId }` and rethrows exceptions unchanged.
