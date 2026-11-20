# FixFlow — API Endpoint Inventory

> Complete inventory of all available REST API endpoints in FixFlow, mapping HTTP contracts, security guards, validation rules, status codes, and test coverage.

All successful JSON responses use the global `{ success: true, data, requestId }` envelope. Errors remain standard NestJS error bodies.

---

## 1. Authentication Endpoints (`AuthModule`)

### `POST /api/auth/register`
- **Controller:** `AuthController` (`src/auth/auth.controller.ts`)
- **Authentication:** Public
- **Allowed Roles:** Any unauthenticated visitor (always creates `REQUESTER`)
- **Request DTO:** `RegisterDto` (`fullName`: 3-80 chars; `email`: valid format, normalized; `password`: 8-72 chars, >=1 letter & >=1 digit)
- **Success Status:** `201 Created`
- **Response Structure:** `{ id: number, fullName: string, email: string, role: "REQUESTER", createdAt: string }`
- **Error Cases:**
  - `400 Bad Request`: Validation failure, empty fields, password too short, unexpected fields (`role`, `id`).
  - `409 Conflict`: Duplicate email address.
- **Test Coverage:** `test/auth.spec.ts` (Tests 1-8)

### `POST /api/auth/login`
- **Controller:** `AuthController` (`src/auth/auth.controller.ts`)
- **Authentication:** Public
- **Allowed Roles:** Any registered user
- **Request DTO:** `LoginDto` (`email`, `password`)
- **Success Status:** `200 OK`
- **Response Structure:** `{ accessToken: string, user: SafeUser }`
- **Error Cases:**
  - `400 Bad Request`: Missing email or password.
  - `401 Unauthorized`: Invalid credentials, non-existent user, or incorrect password.
- **Test Coverage:** `test/auth.spec.ts` (Tests 9-14)

### `GET /api/auth/me`
- **Controller:** `AuthController` (`src/auth/auth.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Any authenticated user
- **Success Status:** `200 OK`
- **Response Structure:** `SafeUser` (no password hash)
- **Error Cases:**
  - `401 Unauthorized`: Missing, expired, or invalid token.
- **Test Coverage:** `test/auth.spec.ts` (Tests 15-16)

---

## 2. Health Endpoint (`HealthModule`)

### `GET /api/health`
- **Controller:** `HealthController` (`src/health/health.controller.ts`)
- **Authentication:** Public
- **Success Status:** `200 OK`
- **Response Structure:** `{ status: "ok" }`
- **Test Coverage:** `test/app.spec.ts` (Tests 1-2)

---

## 3. Category Endpoints (`CategoriesModule`)

### `GET /api/categories`
- **Controller:** `CategoriesController` (`src/categories/categories.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Any authenticated user (`REQUESTER`, `TECHNICIAN`, `DISPATCHER`)
- **Success Status:** `200 OK`
- **Response Structure:** `Category[]` (only active categories)
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 1, 9)

### `POST /api/categories`
- **Controller:** `CategoriesController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(DISPATCHER)`)
- **Allowed Roles:** `DISPATCHER` only
- **Request DTO:** `CreateCategoryDto` (`name`: 3-50 chars trimmed; `description`: 10-300 chars trimmed)
- **Success Status:** `201 Created`
- **Response Structure:** `Category` (`{ id, name, description, isActive: true }`)
- **Error Cases:**
  - `400 Bad Request`: Field lengths out of bounds, missing fields, non-whitelisted properties.
  - `403 Forbidden`: Non-dispatcher callers.
  - `409 Conflict`: Duplicate category name (case-insensitive).
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 2-6)

### `PATCH /api/categories/:id`
- **Controller:** `CategoriesController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(DISPATCHER)`)
- **Allowed Roles:** `DISPATCHER` only
- **Request DTO:** `UpdateCategoryDto` (`name?`, `description?`, `isActive?`)
- **Success Status:** `200 OK`
- **Response Structure:** Updated `Category`
- **Error Cases:**
  - `400 Bad Request`: Empty update body, malformed ID, invalid fields.
  - `403 Forbidden`: Non-dispatcher callers.
  - `404 Not Found`: Category ID not found.
  - `409 Conflict`: Name updated to existing category name.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 7-8)

---

## 4. Service Request Endpoints (`RequestsModule`)

### `POST /api/requests`
- **Controller:** `RequestsController` (`src/requests/requests.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** `REQUESTER` only
- **Request DTO:** `CreateRequestDto` (`title`, `description`, `categoryId`, `building`, `room`, `priority`)
- **Success Status:** `201 Created`
- **Response Structure:** `RequestDetailResponse` (`status: "OPEN"`, populated category, creation history)
- **Error Cases:**
  - `400 Bad Request`: Validation failure, inactive or non-existent category, non-whitelisted fields (`status`, `id`, `requesterId`).
  - `403 Forbidden`: Non-requester users.
  - `409 Conflict`: Requester already has 5 active requests.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 10-16)

### `GET /api/requests`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Scoped by caller role (`REQUESTER`: own; `TECHNICIAN`: assigned; `DISPATCHER`: all)
- **Query DTO:** `QueryRequestsDto` (`search`, `status`, `priority`, `categoryId`, `building`, `page`, `limit`)
- **Success Status:** `200 OK`
- **Response Structure:** `PaginatedRequestsResponse` (`{ items: RequestDetailResponse[], page, limit, total, totalPages }`)
- **Error Cases:**
  - `400 Bad Request`: Negative page, limit > 50, invalid enum value.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 17-26)

### `GET /api/requests/:id`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Dispatcher, owning requester, or assigned technician
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (includes `assignments`, status history, and category)
- **Error Cases:**
  - `400 Bad Request`: Malformed integer ID.
  - `403 Forbidden`: Unrelated user attempting to view private request.
  - `404 Not Found`: Request does not exist.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 27-29)

### `PATCH /api/requests/:id`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** Owning `REQUESTER` only
- **Request DTO:** `UpdateRequestDto`
- **Success Status:** `200 OK`
- **Response Structure:** Updated `RequestDetailResponse`
- **Error Cases:**
  - `400 Bad Request`: Empty body, prohibited fields (`status`, `requesterId`).
  - `403 Forbidden`: Non-owner attempting update.
  - `404 Not Found`: Non-existent request.
  - `409 Conflict`: Attempting to edit a request not in `OPEN` status.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Tests 30-31)

### `POST /api/requests/:id/cancel`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** Owning `REQUESTER` only
- **Success Status:** `200 OK`
- **Response Structure:** Cancelled `RequestDetailResponse` (`status: "CANCELLED"`)
- **Error Cases:**
  - `403 Forbidden`: Non-owner attempting cancellation.
  - `409 Conflict`: Request not in `OPEN` status.
- **Test Coverage:** `test/requests-and-categories.spec.ts` (Test 32)

---

## 5. Dispatch & Lifecycle Endpoints (`RequestsModule`)

### `POST /api/requests/:id/assign`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(DISPATCHER)`)
- **Allowed Roles:** `DISPATCHER` only
- **Request DTO:** `AssignTechnicianDto` (`technicianId`: positive integer)
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (`status: "ASSIGNED"`, `assignedTechnicianId`)
- **Error Cases:**
  - `400 Bad Request`: Target user is not a technician; technician does not support category.
  - `403 Forbidden`: Non-dispatcher callers.
  - `404 Not Found`: Request or technician ID not found.
  - `409 Conflict`: Request not `OPEN`; technician already at capacity (3 active jobs).
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 1-8)

### `POST /api/requests/:id/accept`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(TECHNICIAN)`)
- **Allowed Roles:** Assigned `TECHNICIAN` only
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse`
- **Error Cases:**
  - `403 Forbidden`: Unassigned technician.
  - `409 Conflict`: Request not in `ASSIGNED` status.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 9-10)

### `POST /api/requests/:id/reject`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(TECHNICIAN)`)
- **Allowed Roles:** Assigned `TECHNICIAN` only
- **Request DTO:** `RejectAssignmentDto` (`reason?`: 5-500 chars)
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (status reverts to `OPEN`, `assignedTechnicianId: null`)
- **Error Cases:**
  - `403 Forbidden`: Unassigned technician.
  - `409 Conflict`: Request not in `ASSIGNED` status.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 11-13)

### `POST /api/requests/:id/start`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(TECHNICIAN)`)
- **Allowed Roles:** Assigned `TECHNICIAN` only
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (`status: "IN_PROGRESS"`)
- **Error Cases:**
  - `403 Forbidden`: Unassigned technician.
  - `409 Conflict`: Request not in `ASSIGNED` status.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 14-18)

### `POST /api/requests/:id/resolve`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(TECHNICIAN)`)
- **Allowed Roles:** Assigned `TECHNICIAN` only
- **Request DTO:** `ResolveRequestDto` (`resolutionNote`: 20-1000 chars trimmed)
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (`status: "RESOLVED"`, `resolvedByTechnicianId`)
- **Error Cases:**
  - `400 Bad Request`: Note too short (< 20 chars).
  - `403 Forbidden`: Unassigned technician.
  - `409 Conflict`: Request not in `IN_PROGRESS` status.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 19-24)

### `POST /api/requests/:id/close`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** Owning `REQUESTER` only
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (`status: "CLOSED"`)
- **Error Cases:**
  - `403 Forbidden`: Non-owner caller.
  - `409 Conflict`: Request not in `RESOLVED` status.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 25-28)

### `POST /api/requests/:id/reopen`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** Owning `REQUESTER` only
- **Request DTO:** `ReopenRequestDto` (`reason`: 10-500 chars trimmed)
- **Success Status:** `200 OK`
- **Response Structure:** `RequestDetailResponse` (status reverts to `OPEN`, `assignedTechnicianId: null`)
- **Error Cases:**
  - `400 Bad Request`: Reason too short (< 10 chars).
  - `403 Forbidden`: Non-owner caller.
  - `409 Conflict`: Request not in `RESOLVED` status, or requester already at 5 active requests.
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 29-30)

### `GET /api/requests/:id/history`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Dispatcher, owner Requester, or assigned Technician
- **Success Status:** `200 OK`
- **Response Structure:** `StatusHistory[]` (chronological order)
- **Test Coverage:** `test/dispatch-workflow.spec.ts` (Tests 31-35)

---

## 6. Feedback Endpoints (`RequestsModule`)

### `POST /api/requests/:id/feedback`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** Owning `REQUESTER` only
- **Request DTO:** `SubmitFeedbackDto` (`rating`: integer 1-5; `comment?`: string <= 500 chars)
- **Success Status:** `201 Created`
- **Response Structure:** `Feedback` (`{ id, requestId, requesterId, technicianId, rating, comment, createdAt }`)
- **Error Cases:**
  - `400 Bad Request`: Rating not integer 1-5, comment > 500 chars, non-whitelisted fields.
  - `403 Forbidden`: Non-owner caller.
  - `409 Conflict`: Request not `CLOSED`, or duplicate feedback already submitted.
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Tests 1-15)

### `GET /api/requests/:id/feedback`
- **Controller:** `RequestsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Dispatcher, owner Requester, or assigned/resolved Technician
- **Success Status:** `200 OK`
- **Response Structure:** `Feedback`
- **Error Cases:**
  - `403 Forbidden`: Unauthorized user.
  - `404 Not Found`: No feedback submitted for request.
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Tests 16-18)

---

## 7. Dashboards & Reports Endpoints (`ReportsModule`)

### `GET /api/reports/requester`
- **Controller:** `ReportsController` (`src/reports/reports.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(REQUESTER)`)
- **Allowed Roles:** `REQUESTER` only
- **Success Status:** `200 OK`
- **Response Structure:** `RequesterDashboard`
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Tests 19-20)

### `GET /api/reports/technician`
- **Controller:** `ReportsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(TECHNICIAN)`)
- **Allowed Roles:** `TECHNICIAN` only
- **Success Status:** `200 OK`
- **Response Structure:** `TechnicianDashboard`
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Tests 21-23)

### `GET /api/reports/dispatcher`
- **Controller:** `ReportsController`
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`, `@Roles(DISPATCHER)`)
- **Allowed Roles:** `DISPATCHER` only
- **Success Status:** `200 OK`
- **Response Structure:** `DispatcherDashboard`
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Tests 24-28, 30)

### `GET /api/dashboard`
- **Controller:** `DashboardController` (`src/reports/dashboard.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`)
- **Allowed Roles:** Authenticated caller (auto-dispatches to role-specific dashboard)
- **Success Status:** `200 OK`
- **Response Structure:** `RequesterDashboard | TechnicianDashboard | DispatcherDashboard`
- **Test Coverage:** `test/feedback-and-dashboards.spec.ts` (Test 33)

---

## 8. Lifecycle Instrumented Endpoint (`LifecycleModule`)

### `GET /api/lifecycle/instrumented/:id`
- **Controller:** `LifecycleController` (`src/lifecycle/lifecycle.controller.ts`)
- **Authentication:** `Bearer <JWT>` (`JwtAuthGuard`, `RolesGuard`)
- **Allowed Roles:** Authenticated (`REQUESTER`, `TECHNICIAN`, `DISPATCHER`)
- **Interceptor:** Global `APP_INTERCEPTOR` (`TransformInterceptor`)
- **Success Status:** `200 OK`
- **Response Structure:** `{ success: true, data: { ... }, requestId: string }`
- **Response Header:** `X-Request-Id: <UUID>`
- **Error Cases:**
  - `401 Unauthorized`: Token missing or invalid (rejected at Guard before Pipe/Controller/Interceptor).
  - `400 Bad Request`: Malformed ID parameter (rejected at ParseIntPipe before Controller/Interceptor).
- **Test Coverage:** `test/lifecycle-and-security.spec.ts` (Tests 4-5)
