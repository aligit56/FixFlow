# FixFlow — Security and Hardening Audit

> Comprehensive security, authorization, and vulnerability evaluation for FixFlow Campus Maintenance and Service Dispatch System.

---

## 1. Authentication Security

| Check | Specification Requirement | Implementation Evidence | Result |
|---|---|---|---|
| **Password Hashing** | Salted and hashed passwords; never store or return plaintext passwords or hashes | Implemented via `bcrypt.hash(password, 10)` in `AuthService` and `SeedService`. `passwordHash` stripped in `sanitizeUser()` before returning. | **PASS** |
| **Password Complexity** | 8–72 characters, >=1 letter, >=1 digit. Do not silently trim passwords | Validated in `RegisterDto` via `@Length(8, 72)` and regex `@Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/)`. No `@Trim()` applied to password. | **PASS** |
| **Email Normalization** | Normalized to lowercase and trimmed before uniqueness check | Implemented in `RegisterDto` via `@Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)`. | **PASS** |
| **Duplicate Prevention** | Reject duplicate emails with HTTP 409 | Checked in `AuthService.register()` inside `store.runInTransaction()` to prevent race conditions. | **PASS** |
| **JWT Secrets & Expiry** | Sign tokens using environment variable; configurable expiry | Configured in `AuthModule` via `ConfigService.get('JWT_SECRET')` and `ConfigService.get('JWT_EXPIRY', '1h')`. | **PASS** |
| **Token Verification** | Reject missing, invalid, or expired tokens with HTTP 401 | Enforced globally via `JwtAuthGuard` and Passport `JwtStrategy`. Tested in `test/auth.spec.ts`. | **PASS** |

---

## 2. Role-Based Access Control (RBAC) & Ownership Security

| Check | Specification Requirement | Implementation Evidence | Result |
|---|---|---|---|
| **Privilege Escalation** | Public registration must always create `REQUESTER` | `AuthService.register()` hardcodes `role: UserRole.REQUESTER`. `RegisterDto` uses `forbidNonWhitelisted` to reject any incoming `role` or `id`. | **PASS** |
| **Privileged Seeding** | Technician and Dispatcher accounts seeded via CLI/startup only | Implemented in `SeedService`. No public endpoint exists for technician or dispatcher registration. | **PASS** |
| **Role Enforcement** | Operations restricted by role decorator and role guard | Implemented via `@Roles(UserRole.DISPATCHER)`, `@Roles(UserRole.TECHNICIAN)`, `@Roles(UserRole.REQUESTER)` and `RolesGuard`. | **PASS** |
| **Record Ownership** | Role alone must not grant access to another user's records | `AuthorizationService.assertRequestAccess()` and `assertRequestOwnership()` verify caller identity against record `requesterId` or `assignedTechnicianId`. | **PASS** |
| **Cross-Role Operation Rejections** | Requesters cannot assign; Technicians cannot close; Dispatchers cannot rate | Verified across `test/requests-and-categories.spec.ts`, `test/dispatch-workflow.spec.ts`, and `test/feedback-and-dashboards.spec.ts`. | **PASS** |

---

## 3. Input Validation & Injection Hardening

| Check | Specification Requirement | Implementation Evidence | Result |
|---|---|---|---|
| **Global Validation** | Strict DTO validation with transform, whitelist, and forbidNonWhitelisted | Registered globally in `AppModule` via `APP_PIPE` with `{ transform: true, whitelist: true, forbidNonWhitelisted: true }`. | **PASS** |
| **Parameter Sanitization** | Route IDs validated as positive integers | All route parameters validated with `ParseIntPipe`. Malformed parameters (`abc`, `1.5`, `-5`) return HTTP 400. | **PASS** |
| **Mass Assignment Protection** | Unknown or prohibited fields rejected | Any property not declared in DTO throws HTTP 400 Bad Request immediately. | **PASS** |
| **Human Text Trimming** | Human-readable text trimmed before measuring length | Applied across `CreateRequestDto`, `UpdateRequestDto`, `ResolveRequestDto`, `ReopenRequestDto`, and `SubmitFeedbackDto`. | **PASS** |

---

## 4. Cross-Cutting Logging & Privacy

| Check | Specification Requirement | Implementation Evidence | Result |
|---|---|---|---|
| **Request Tracing** | Generate and attach `X-Request-Id` to all responses | Implemented in `RequestLoggingMiddleware`. Generates UUIDv4 or propagates incoming `X-Request-Id`. | **PASS** |
| **Credential Privacy** | Never log passwords, tokens, or full authorization headers | `RequestLoggingMiddleware` logs only `[METHOD] url status duration [reqId]`. Request bodies, passwords, and tokens are completely excluded. | **PASS** |
| **Error Leakage Prevention** | No internal stack traces leaked in HTTP responses | NestJS standard `HttpException` format used across all controllers and services. | **PASS** |

---

## 5. Concurrency & Atomicity Security

| Check | Specification Requirement | Implementation Evidence | Result |
|---|---|---|---|
| **Race Condition Guard** | Prevent double-assignments, concurrent limit bypasses | `PostgresStore` uses a transaction-scoped advisory lock around `runInTransaction()`; database constraints also enforce unique identities and feedback. | **PASS** |
| **Transaction Rollback** | Failed transactions must not leave partial changes or audit history | PostgreSQL transactions roll back all writes on failure; the in-memory provider restores its snapshot in tests. Workflow rollback is covered in `test/dispatch-workflow.spec.ts` (Test 31). | **PASS** |

---

## 6. Dependency Vulnerability Assessment (`npm audit`)

An audit of the project dependencies was executed on the local workspace:

- **Production Dependencies (`dependencies`):**
  - `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`: **0 vulnerabilities**
  - `@nestjs/config`, `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`: **0 vulnerabilities**
  - `bcrypt`, `@types/bcrypt`: **0 vulnerabilities**
  - `pg`: **0 vulnerabilities**
  - `class-validator`, `class-transformer`: **0 vulnerabilities**
  - `rxjs`, `reflect-metadata`: **0 vulnerabilities**
  - **Result: 0 Production Vulnerabilities Detected.**

- **Development Dependencies (`devDependencies`):**
  - 39 advisories (25 moderate, 12 high, 2 critical) in the current development dependency tree.
  - These tools run exclusively during local development and testing (`npm test` / `nest build`) and are never exposed in production HTTP request handling.
  - Recommended action: Keep existing stable versions to maintain CommonJS/Jest compatibility with NestJS 11 LTS. Avoid `npm audit fix --force` as it forces a major breaking upgrade to `@nestjs/cli@12`.
