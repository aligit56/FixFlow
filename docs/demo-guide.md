# FixFlow — University Project Viva & Demonstration Guide

> **Project:** FixFlow — Campus Maintenance and Service Dispatch System  
> **Course:** Full Stack Web Development (CS-301) · Air University Islamabad  
> **Technology:** NestJS 11 LTS · TypeScript 5.7 · Node.js 24 LTS

---

## 1. Project Introduction & Problem Solved
Universities frequently struggle with manual maintenance complaint dispatching. Requests for broken projectors, water leakages, and electrical faults are logged through informal WhatsApp messages or phone calls, leading to lost tickets, improper technician assignments, duplicate work, and unconfirmed fixes.

**FixFlow** provides an automated, role-governed REST API that:
1. Allows campus members (**Requesters**) to submit and track maintenance requests.
2. Enables facilities coordinators (**Dispatchers**) to assign eligible technicians within strict workload limits.
3. Empowers maintenance staff (**Technicians**) to accept, start, and resolve jobs with verified repair notes.
4. Ensures requesters confirm completion and leave ratings that build verified technician performance metrics.

---

## 2. Architecture & Design Principles

### A. Modular Structure
FixFlow is partitioned into distinct NestJS feature modules:
- `AuthModule`: Handles registration, login, JWT strategy, and guards.
- `UsersModule`: User lookup and demo account seeder.
- `CategoriesModule`: Maintenance service catalog management.
- `RequestsModule`: Complete maintenance ticket lifecycle and feedback.
- `ReportsModule`: Role-scoped dashboards and analytics.
- `LifecycleModule`: Instrumented cross-cutting demonstration.
- `StorageModule`: PostgreSQL data layer and transaction manager (in-memory in Jest).

### B. Custom Injection Token (`FIXFLOW_STORE`)
To prevent vendor lock-in and satisfy academic grading criteria, storage is accessed through a custom injection token:
```typescript
@Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore
```
This allows swapping the storage implementation (e.g. from in-memory to PostgreSQL or Prisma) with **zero modifications** to controller or service business logic.

### C. Concurrency & Mutex
PostgreSQL operations use a transaction-scoped advisory lock (`store.runInTransaction`). Simultaneous competing requests (such as two dispatchers assigning the last technician slot or duplicate registrations) are serialized across API instances and rolled back cleanly upon error.

---

## 3. Step-by-Step Live Demonstration Script

Follow these steps during your live presentation or viva:

### Step 1: Start Server & Demonstrate Seeding
```powershell
npm run build
npm run start:prod
```
Keep this server running for the **manual Postman walkthrough** in Step 3. If you want to run the automated Newman suite in Step 2 instead, stop this server first; the test script starts and stops its own server.

Point out in console logs:
- Auto-seeder initializes 4 categories: `Electrical`, `Plumbing`, `IT Support`, `Furniture`.
- Auto-seeder initializes 6 demonstration accounts:
  - Requesters: `requester1@fixflow.com`, `requester2@fixflow.com`
  - Technicians: `tech1@fixflow.com` (Electrical/IT), `tech2@fixflow.com` (Plumbing/Furniture), `tech3@fixflow.com` (Electrical/Plumbing)
  - Dispatcher: `dispatcher@fixflow.com`
  - Password for all: `Password123`

### Step 2: Run Newman Automated Test Suite
Open a second PowerShell window:
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-postman-tests.ps1
```
Run the entire line from the FixFlow repository root. Include `powershell.exe -` at the beginning; typing only `ExecutionPolicy Bypass ...` causes the error shown in the screenshot.

The included runner uses the `DATABASE_URL` from `.env` and port 3000. For an
isolated rerun, follow the test-database instructions in the README and use a
fresh disposable database; `fixflow_postman` already contains the completed
run's data. Do not drop or reset the regular `fixflow` database.

Show the examiner:
- **66 requests** executed across 13 folders.
- **100 assertions** passed with **0 failures**.
- The verified run completed in **10.6 seconds**.

### Step 3: Walk Through the Complete Request Lifecycle in Postman
For a manual walkthrough in the Postman app, use a disposable database as
described in the README. If the isolated API is running on port 3001, set the
Postman environment's `baseUrl` to `http://localhost:3001/api`; the imported
environment defaults to port 3000.
- Keep the API server from Step 1 running. Check `http://localhost:3000/api/health` in Postman using `Diagnostic Health Check`.
- In the Postman VS Code extension sidebar, select **Import** → **File**. Choose `C:\Users\Ali\Desktop\FixFlow\postman\FixFlow.postman_collection.json`. Repeat the import for `C:\Users\Ali\Desktop\FixFlow\postman\FixFlow.local.postman_environment.json`; these are two separate JSON files.
- If **File** closes without adding the collection, choose **Import** → **Folder**, select `C:\Users\Ali\Desktop\FixFlow\postman`, check `FixFlow.postman_collection.json` in the import list, then click **Import**. Avoid selecting the environment again if it is already present.
- Select the **FixFlow Local Environment**. Its `baseUrl` should be `http://localhost:3000/api`.
- Send requests in the order below. Login requests save their JWT tokens to the selected environment automatically; use the relevant login before making requests for that role.

> **Postman API key prompt:** If the extension asks for a Postman API key, create one in your Postman account under **Settings → Account settings → API keys** (or visit `https://go.postman.co/settings/me/api-keys`). Paste the key into the extension prompt. It is separate from the FixFlow demo password and JWT; never share or commit the key.

1. **Login:** Send `Login Requester 1` -> Token automatically saved to environment.
2. **Create Ticket:** Send `Requester 1 Creates Service Request 1` -> Status is `OPEN`. Show that `requesterId` was derived from token, not body.
3. **Dispatcher Assignment:**
   - Attempt to assign `tech2` to an Electrical request -> Shows `400 Bad Request` (incompatible category).
   - Assign `tech1` -> Status changes to `ASSIGNED`.
4. **Technician Action:**
   - Tech 1 sends `Tech 1 Starts Work` -> Status changes to `IN_PROGRESS`.
   - Tech 1 sends `Tech 1 Resolves Request` with resolution note -> Status changes to `RESOLVED`.
5. **Requester Closes Ticket:**
   - Requester sends `Owning Requester Closes Request` -> Status changes to `CLOSED`.
6. **Submit Feedback:**
   - Requester submits rating `5` -> Attributed to Tech 1.
7. **View Reports:**
   - Send `Get Technician 1 Dashboard` -> Shows `closed: 1, feedbackCount: 1, averageRating: 5.0`.
8. **View Audit History:**
   - Send `Requester Retrieves Status History` -> Shows 5 sequential status transitions (`null -> OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED`).
9. **Lifecycle Tracing:**
   - Send `Instrumented Route Enveloped Response` -> Shows `{ success: true, data: ..., requestId }` and header `X-Request-Id`.

---

## 4. Likely Viva Questions & Answers

### Q1: Why did you choose NestJS over plain Express?
**Answer:** NestJS provides an enterprise-grade modular architecture out of the box with built-in Dependency Injection (IoC), TypeScript type safety, and decorators for decorators/guards. This separates routing, business validation, and data persistence cleanly, unlike Express which often ends up as unmaintainable spaghetti code.

### Q2: What is `FIXFLOW_STORE` and why did you use a custom token?
**Answer:** In NestJS, dependency injection usually resolves classes by their constructor type. However, for an abstraction like `IFixFlowStore` (an interface), TypeScript interfaces disappear at runtime. Using a string/symbol injection token (`FIXFLOW_STORE`) enables binding any implementation to the contract. We proved this in `test/app.spec.ts` by replacing the store with a fake test store without changing any service code.

### Q3: How do you prevent race conditions with PostgreSQL storage?
**Answer:** Every multi-step write runs in a PostgreSQL transaction and acquires the same transaction-scoped advisory lock before checking state. The lock coordinates competing API instances, while database constraints enforce unique emails, category names, and one feedback record per request. Any failed workflow rolls back its data and audit records together.

### Q4: How is Role-Based Access Control (RBAC) enforced?
**Answer:** We use a two-tier defense:
1. `JwtAuthGuard` checks the JWT token signature and extracts the user.
2. `RolesGuard` reads role metadata attached via our custom `@Roles()` decorator and verifies that `user.role` matches.
3. At the service level, `AuthorizationService` enforces record ownership (`requesterId === user.id` or `assignedTechnicianId === user.id`). Having the right role alone is not enough to view someone else's private ticket.

### Q5: What happens when a request is reopened and reassigned to another technician?
**Answer:** When reopened, the status reverts to `OPEN`, the previous technician assignment is cleared (`assignedTechnicianId = null`), and the requester's active limit is re-checked. When reassigned and resolved by a second technician, `resolvedByTechnicianId` records the final technician. When feedback is submitted, the rating is attributed strictly to the technician who performed the final fix, not the earlier technician.

### Q6: How does the response interceptor work?
**Answer:** `TransformInterceptor` intercepts the outgoing response stream using RxJS `map`. It wraps successful response data inside `{ success: true, data, requestId }`, pulling the request ID generated by `RequestLoggingMiddleware`. If an exception occurs, the interceptor does not interfere, allowing standard NestJS HTTP error filters to output proper status codes (400, 401, 403, 404, 409).
