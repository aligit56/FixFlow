# FixFlow — Campus Maintenance and Service Dispatch System

**Course:** CS-301 Full Stack Web Development (Fall 2026) — Assignment 2  
**Institution:** Air University Islamabad, Department of Computer Science  
**Student Name:** Muhammad Ali<br>
**Student Roll Number:** 241896  
**Project:** FixFlow (NestJS 11 LTS + TypeScript 5.7 REST API)

## Assignment Overview

FixFlow is a backend REST API for managing campus maintenance requests at Air University Islamabad. Built for **CS-301 Full Stack Web Development (Fall 2026) — Assignment 2**.

Campus members submit service requests (broken projector, leaking pipe, electrical faults), a dispatcher assigns suitable technicians according to supported categories and workload capacity, technicians record progress and resolution notes, and the requester confirms completion and submits feedback.

## Technology Stack

| Technology | Purpose |
|------------|---------|
| **NestJS 11 LTS** | Backend modular framework |
| **TypeScript 5.7** | Type-safe language |
| **Node.js 24 LTS** | JavaScript runtime |
| **Passport & JWT** | Bearer token authentication & route protection |
| **bcrypt** | Secure salt-and-hash password storage |
| **class-validator** | DTO input validation & constraints |
| **class-transformer** | Payload transformation & email normalization |
| **PostgreSQL (`pg`)** | Durable relational persistence and atomic transactions |
| **Jest + Supertest** | Automated unit, integration, and E2E testing |
| **Storage abstraction** | PostgreSQL at runtime; in-memory provider for isolated tests |

## Prerequisites

- **Node.js** ≥ 20 (tested with v24.19.0)
- **npm** ≥ 10 (tested with v11.17.0)
- **PostgreSQL** (create an empty `fixflow` database before starting the API)
- **Git** (version control)

## Installation & Setup

```powershell
# Navigate to the project folder
cd C:\Users\Ali\Desktop\FixFlow

# Install dependencies
npm install

# Copy environment template
copy .env.example .env

# In pgAdmin/psql, create an empty database named fixflow:
# CREATE DATABASE fixflow;
# Then edit .env and set DATABASE_URL for your local PostgreSQL server
```

### Environment Configuration (`.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP port the server listens on | `3000` |
| `NODE_ENV` | Environment mode | `development` |
| `STORAGE_DRIVER` | Runtime storage provider (`postgres` or `memory`) | `postgres` |
| `DATABASE_URL` | PostgreSQL connection string for the pre-created `fixflow` database | *(Required for PostgreSQL)* |
| `JWT_SECRET` | **Required** secret key used to sign/verify JWT tokens (no hardcoded fallback) | *(Required in `.env`)* |
| `JWT_EXPIRY` | Token lifespan | `1h` |
| `DEMO_PASSWORD` | Default password for seeded accounts | `Password123` |
| `AUTO_SEED` | Auto-seed categories, users, and representative requests on server start | `true` |

On startup, FixFlow applies the versioned SQL migration in
`database/migrations/001_initial_schema.sql`. The PostgreSQL database itself must
already exist. Keep the real connection string in `.env`; do not commit it.
Jest always selects the in-memory provider and does not connect to PostgreSQL.

## Running the Application

```powershell
# Start development server with hot-reload
npm run start:dev

# Build production bundle
npm run build

# Start production server
npm run start:prod

# Run all automated tests
npm test

# Run tests with code coverage
npm run test:cov

# Run Newman automated Postman test suite (66 requests, 100 assertions)
npm run test:postman

# Or run the automated background runner (starts server, executes Newman, stops server)
powershell -ExecutionPolicy Bypass -File scripts/run-postman-tests.ps1

# Run standalone seed script
npm run seed
```

## User Roles & Permissions

FixFlow defines three system roles:

1. **`REQUESTER`**:
   - Campus members who submit maintenance complaints.
   - Can register publicly (`POST /api/auth/register`).
   - Can view and manage their own requests, confirm completion, or reopen with reasons.
2. **`TECHNICIAN`**:
   - Maintenance staff who perform physical repairs.
   - Associated with specific supported categories (e.g. Electrical, Plumbing).
   - Can start work (`IN_PROGRESS`) and complete work with resolution notes (`RESOLVED`).
   - Created only through seed data (public registration forbidden).
3. **`DISPATCHER`**:
   - Facilities administrators.
   - Manage categories, assign eligible technicians to requests, and view system analytics.
   - Created only through seed data (public registration forbidden).

## Demonstration Accounts

When the server starts with `AUTO_SEED=true`, the following demo accounts are stored in PostgreSQL (or in memory when explicitly selected):

> **Default Password for all seeded accounts:** `Password123`

| Name | Role | Email | Supported Categories |
|------|------|-------|----------------------|
| **Requester One** | `REQUESTER` | `requester1@fixflow.com` | N/A |
| **Requester Two** | `REQUESTER` | `requester2@fixflow.com` | N/A |
| **Tech Electrical & IT** | `TECHNICIAN` | `tech1@fixflow.com` | `1` (Electrical), `3` (IT Support) |
| **Tech Plumbing & Furniture** | `TECHNICIAN` | `tech2@fixflow.com` | `2` (Plumbing), `4` (Furniture) |
| **Tech Electrical & Plumbing** | `TECHNICIAN` | `tech3@fixflow.com` | `1` (Electrical), `2` (Plumbing) |
| **Campus Facilities Dispatcher** | `DISPATCHER` | `dispatcher@fixflow.com` | System-wide access |

### Seeded Categories

| ID | Name | Description | Active |
|----|------|-------------|--------|
| `1` | Electrical | Electrical wiring, switches, lighting, and power outlets | `true` |
| `2` | Plumbing | Water pipes, drainage, washrooms, and leakage repairs | `true` |
| `3` | IT Support | Campus networks, projectors, WiFi, and lab workstations | `true` |
| `4` | Furniture | Desks, chairs, whiteboards, and door/window fittings | `true` |

Automatic startup seeding also creates five representative requests across the `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, and `CLOSED` states, with status history, assignment records, and one sample feedback entry. `npm run seed` safely adds missing demo data without truncating existing database records.

---

## Authentication Endpoints & PowerShell Examples

All successful JSON responses are returned in `{ "success": true, "data": ..., "requestId": "..." }`. The payload shown in each example is the value of `data`; HTTP error responses remain standard NestJS error bodies.

### 1. Register a Requester
- **Route:** `POST /api/auth/register`
- **Access:** Public
- **Status Code:** `201 Created` (or `409 Conflict` if duplicate, `400 Bad Request` if invalid)
- **Rules:**
  - `fullName`: 3–80 characters (trimmed, whitespace-only rejected).
  - `email`: Valid format, automatically trimmed and lowercased.
  - `password`: 8–72 characters, must contain at least one letter and one digit.
  - Always assigns `REQUESTER` role. Any attempt to pass `role`, `id`, or other properties is rejected with `400`.

**PowerShell Example:**
```powershell
$body = @{
    fullName = "Hamza Khan"
    email = "hamza@students.au.edu.pk"
    password = "Password123"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/auth/register" `
    -Method Post `
    -Body $body `
    -ContentType "application/json"
```

**Response (201 Created):**
```json
{
  "id": 7,
  "fullName": "Hamza Khan",
  "email": "hamza@students.au.edu.pk",
  "role": "REQUESTER",
  "supportedCategoryIds": [],
  "createdAt": "2026-11-20T18:42:25.000Z"
}
```

---

### 2. User Login
- **Route:** `POST /api/auth/login`
- **Access:** Public
- **Status Code:** `200 OK` (or `401 Unauthorized` for invalid credentials)

**PowerShell Example:**
```powershell
$credentials = @{
    email = "dispatcher@fixflow.com"
    password = "Password123"
} | ConvertTo-Json

$loginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/login" `
    -Method Post `
    -Body $credentials `
    -ContentType "application/json"

$token = $loginResponse.data.accessToken
Write-Host "JWT Token received: $token"
```

**Response (200 OK):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 6,
    "fullName": "Campus Facilities Dispatcher",
    "email": "dispatcher@fixflow.com",
    "role": "DISPATCHER",
    "supportedCategoryIds": [],
    "createdAt": "2026-11-20T18:42:04.000Z"
  }
}
```

---

### 3. Get Current User Profile
- **Route:** `GET /api/auth/me`
- **Access:** Authenticated (Requires Bearer JWT)
- **Status Code:** `200 OK` (or `401 Unauthorized` if token missing/expired)

**PowerShell Example:**
```powershell
$headers = @{
    Authorization = "Bearer $token"
}

Invoke-RestMethod -Uri "http://localhost:3000/api/auth/me" `
    -Method Get `
    -Headers $headers
```

**Response (200 OK):**
```json
{
  "id": 6,
  "fullName": "Campus Facilities Dispatcher",
  "email": "dispatcher@fixflow.com",
  "role": "DISPATCHER",
  "supportedCategoryIds": [],
  "createdAt": "2026-11-20T18:42:04.000Z"
}
```

---

## Category Management Endpoints

| Method | Endpoint | Allowed Roles | Description | Status Codes |
|--------|----------|---------------|-------------|--------------|
| `GET` | `/api/categories` | Authenticated | List all active categories | `200` |
| `POST` | `/api/categories` | `DISPATCHER` | Create new category (unique name) | `201`, `400`, `403`, `409` |
| `PATCH` | `/api/categories/:id` | `DISPATCHER` | Update category name/description/active | `200`, `400`, `403`, `404`, `409` |
| `DELETE` | `/api/categories/:id` | `DISPATCHER` | Soft-deactivate category (`isActive: false`) | `200`, `403`, `404` |

### Create Category Example (PowerShell)
```powershell
$headers = @{ Authorization = "Bearer $dispatcherToken" }
$body = @{
    name = "Audio Visual"
    description = "Projectors, microphones, smart podiums, and acoustics"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/categories" `
    -Method Post `
    -Headers $headers `
    -Body $body `
    -ContentType "application/json"
```

---

## Service Request Endpoints

| Method | Endpoint | Allowed Roles | Description | Status Codes |
|--------|----------|---------------|-------------|--------------|
| `POST` | `/api/requests` | `REQUESTER` | Create request (max 5 active limit) | `201`, `400`, `401`, `403`, `409` |
| `GET` | `/api/requests` | Authenticated | Filtered & paginated list (scoped by role) | `200`, `400`, `401` |
| `GET` | `/api/requests/:id` | Authenticated | Request details + category + assignment history + audit history | `200`, `401`, `403`, `404` |
| `PATCH` | `/api/requests/:id` | Owning `REQUESTER` | Edit OPEN request fields | `200`, `400`, `401`, `403`, `404`, `409` |
| `POST` | `/api/requests/:id/cancel` | Owning `REQUESTER` | Cancel OPEN request | `200`, `401`, `403`, `404`, `409` |

### 1. Create Service Request (PowerShell)
```powershell
$headers = @{ Authorization = "Bearer $requesterToken" }
$body = @{
    title = "Projector Bulb Dead in Room 102"
    description = "The ceiling projector bulb died during lecture and will not turn on"
    categoryId = 3
    building = "Academic Block A"
    room = "102"
    priority = "HIGH"
} | ConvertTo-Json

$request = Invoke-RestMethod -Uri "http://localhost:3000/api/requests" `
    -Method Post `
    -Headers $headers `
    -Body $body `
    -ContentType "application/json"
```

**Response (201 Created):**
```json
{
  "id": 1,
  "requesterId": 1,
  "title": "Projector Bulb Dead in Room 102",
  "description": "The ceiling projector bulb died during lecture and will not turn on",
  "categoryId": 3,
  "building": "Academic Block A",
  "room": "102",
  "priority": "HIGH",
  "status": "OPEN",
  "assignedTechnicianId": null,
  "resolvedByTechnicianId": null,
  "createdAt": "2026-11-20T18:55:00.000Z",
  "updatedAt": "2026-11-20T18:55:00.000Z",
  "category": {
    "id": 3,
    "name": "IT Support",
    "description": "Campus networks, projectors, WiFi, and lab workstations",
    "isActive": true
  },
  "history": [
    {
      "id": 1,
      "requestId": 1,
      "oldStatus": null,
      "newStatus": "OPEN",
      "actorId": 1,
      "note": "Request created",
      "createdAt": "2026-11-20T18:55:00.000Z"
    }
  ]
}
```

The detail response also contains an `assignments` array with each assignment's technician, dispatcher, and timestamp.

---

### 2. Search, Filter, and Paginate Requests
- **Route:** `GET /api/requests?search=projector&status=OPEN&priority=HIGH&page=1&limit=10`
- **Visibility Scoping:**
  - `REQUESTER`: sees only their own requests (`requesterId === user.id`).
  - `TECHNICIAN`: sees only requests assigned to them (`assignedTechnicianId === user.id`).
  - `DISPATCHER`: sees all requests system-wide.

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `search` | `string` | N/A | Case-insensitive title keyword search |
| `status` | `enum` | N/A | `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `CANCELLED` |
| `priority` | `enum` | N/A | `LOW`, `MEDIUM`, `HIGH` |
| `categoryId` | `number` | N/A | Filter by positive category ID |
| `building` | `string` | N/A | Exact building name match (case-insensitive) |
| `page` | `number` | `1` | Page number (integer ≥ 1) |
| `limit` | `number` | `10` | Records per page (integer 1–50) |

---

### 3. Edit Request
- **Route:** `PATCH /api/requests/:id`
- **Rules:**
  - Permitted only while status is `OPEN`. Attempts to edit `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, or `CANCELLED` requests return **409 Conflict**.
  - Only the owning requester may edit. Attempts by other users return **403 Forbidden**.
  - Prohibited fields (`status`, `requesterId`, `id`, `assignedTechnicianId`) are rejected with **400 Bad Request**.

---

### 4. Cancel Request
- **Route:** `POST /api/requests/:id/cancel` (also supports `PATCH /api/requests/:id/cancel`)
- **Rules:**
  - Permitted only while status is `OPEN`.
  - Only owning requester can cancel.
  - Updates status to `CANCELLED`, updates `updatedAt`, and appends an audit history entry.
  - Repeated cancellation returns **409 Conflict**.

---

## Dispatch Workflow & Technician Assignment (Phase 4)

### Request Lifecycle & State Transitions

Technician acceptance and rejection are optional workflow extensions. Rejection returns an `ASSIGNED` request to `OPEN`; the required workflow can proceed directly from assignment to starting work.

```
                    ┌─────────────┐
                    │    OPEN     │◄────────────┐
                    └──────┬──────┘             │
                      ▲    │                    │ (Reopen with reason)
      (Reject by Tech)│    │ (Assign by Disp)   │
                      │    ▼                    │
                    ┌─────────────┐             │
                    │  ASSIGNED   │             │
                    └──────┬──────┘             │
                           │                    │
                           │ (Start by Tech)    │
                           ▼                    │
                    ┌─────────────┐             │
                    │ IN_PROGRESS │             │
                    └──────┬──────┘             │
                           │                    │
                           │ (Resolve by Tech)  │
                           ▼                    │
                    ┌─────────────┐             │
                    │  RESOLVED   ├─────────────┘
                    └──────┬──────┘
                           │
                           │ (Close by Requester)
                           ▼
                    ┌─────────────┐
                    │   CLOSED    │ (Terminal)
                    └─────────────┘
                           
  From OPEN:
    OPEN ──(Cancel by Requester)──► CANCELLED (Terminal)
```

### Dispatch Endpoints

#### 1. Assign Technician
- **Route:** `POST /api/requests/:id/assign`
- **Role:** `DISPATCHER` only.
- **Payload:** `{ "technicianId": 3 }`
- **Rules:**
  - Request must be in `OPEN` status (returns `409 Conflict` if already assigned or not open).
  - Target user must exist and have role `TECHNICIAN` (`400 Bad Request` if user is requester/dispatcher).
  - Technician must support the request's category (`400 Bad Request` if category not in `supportedCategories`).
  - Technician must have fewer than 3 active jobs (`409 Conflict` if workload limit reached).
  - Creates an `AssignmentRecord` and logs `OPEN -> ASSIGNED` in status history.

#### 2. Start Work
- **Route:** `POST /api/requests/:id/start`
- **Role:** Assigned `TECHNICIAN` only (`403 Forbidden` for other technicians/users).
- **Rules:**
  - Request must be in `ASSIGNED` status (`409 Conflict` if in another status).
  - Transitions request to `IN_PROGRESS`.
  - Logs `ASSIGNED -> IN_PROGRESS` in status history.

#### 5. Resolve Request
- **Route:** `POST /api/requests/:id/resolve`
- **Role:** Assigned `TECHNICIAN` only (`403 Forbidden` for other technicians/users).
- **Payload:** `{ "resolutionNote": "Replaced faulty compressor capacitor and recharged refrigerant." }` (20–1000 characters).
- **Rules:**
  - Request must be in `IN_PROGRESS` status (`409 Conflict` if still assigned or open).
  - Transitions request to `RESOLVED`.
  - Preserves `resolvedByTechnicianId` for feedback attribution in later phases.
  - Releases technician workload capacity immediately upon resolution.
  - Logs `IN_PROGRESS -> RESOLVED` in status history with the technician's resolution note.

#### 6. Close Request
- **Route:** `POST /api/requests/:id/close`
- **Role:** Owning `REQUESTER` only (`403 Forbidden` for other requesters/users).
- **Rules:**
  - Request must be in `RESOLVED` status (`409 Conflict` if still in progress or assigned).
  - Transitions request to `CLOSED` (terminal state).
  - Logs `RESOLVED -> CLOSED` in status history.

#### 7. Reopen Request
- **Route:** `POST /api/requests/:id/reopen`
- **Role:** Owning `REQUESTER` only (`403 Forbidden` for other requesters/users).
- **Payload:** `{ "reason": "AC started leaking again 2 hours after technician left." }` (10–500 characters).
- **Rules:**
  - Request must be in `RESOLVED` status (`409 Conflict` if closed or in other state).
  - Verifies requester does not exceed active limit (≤ 5 active requests).
  - Clears `assignedTechnicianId` to `null`.
  - Reverts status back to `OPEN` for dispatcher re-triage.
  - Logs `RESOLVED -> OPEN` in status history with reopening reason.

#### 8. View Status History
- **Route:** `GET /api/requests/:id/history`
- **Role:** Authenticated `DISPATCHER`, owning `REQUESTER`, or assigned `TECHNICIAN`.
- **Response:** Chronological array of `StatusHistory` objects.

---

### Business Rules & Concurrency Controls

| Rule | Limit / Behavior | Enforced In |
|------|------------------|-------------|
| **Technician Capacity** | Maximum **3** active jobs (`ASSIGNED` or `IN_PROGRESS`) per technician. `RESOLVED`, `CLOSED`, and `CANCELLED` release capacity. | `POST /api/requests/:id/assign` |
| **Requester Capacity** | Maximum **5** active requests per requester. | `POST /api/requests`, `POST /api/requests/:id/reopen` |
| **Category Matching** | Technicians can only be assigned to requests matching one of their `supportedCategories`. | `POST /api/requests/:id/assign` |
| **Resolution Note** | Requires **20 to 1000** characters describing the work performed. | `POST /api/requests/:id/resolve` |
| **Reopen Reason** | Requires **10 to 500** characters explaining why the issue is not fixed. | `POST /api/requests/:id/reopen` |
| **Feedback Attribution** | `resolvedByTechnicianId` is recorded on resolution and preserved across closing. | `POST /api/requests/:id/resolve` |
| **Transaction Isolation** | PostgreSQL transactions acquire a database advisory lock before check-and-update workflows, so concurrent API instances cannot over-assign technicians or exceed requester limits; failures roll back all writes. | `PostgresStore.runInTransaction` |

---

## Feedback, Ratings, Dashboards & Metrics (Phase 5)

### 1. Feedback Submission
- **Route:** `POST /api/requests/:id/feedback`
- **Access:** Authenticated `REQUESTER` (must own the request).
- **Status Gate:** Request status must be `CLOSED` (returns `409 Conflict` if in another status).
- **Duplicate Protection:** Only one feedback allowed per request (`409 Conflict` on duplicate).
- **Payload (`SubmitFeedbackDto`):**
  ```json
  {
    "rating": 5,
    "comment": "Prompt and clean repair work!"
  }
  ```
  - `rating`: Integer from 1 to 5 (`@IsInt()`, `@Min(1)`, `@Max(5)`).
  - `comment`: Optional string up to 500 characters (`@MaxLength(500)`).
- **Technician Attribution:** Feedback is automatically attributed to `resolvedByTechnicianId` (the technician who completed the final repair). If a request was reassigned, previous technicians do not receive the rating.
- **Response:** `201 Created` with created feedback record.

### 2. Feedback Retrieval
- **Route:** `GET /api/requests/:id/feedback`
- **Access:**
  - `REQUESTER`: can view feedback for their own requests (`403 Forbidden` for other requesters).
  - `TECHNICIAN`: can view feedback for requests they were assigned to or resolved (`403 Forbidden` for unrelated technicians).
  - `DISPATCHER`: can view feedback for any request.
- **Response:** `200 OK` with feedback object, or `404 Not Found` if no feedback submitted yet.

---

### 3. Role-Based Dashboards & Operational Reports

#### A. Requester Dashboard
- **Route:** `GET /api/reports/requester` (also via `GET /api/dashboard`)
- **Access:** `REQUESTER` only.
- **Scoping:** Scoped strictly to the authenticated requester's own requests.
- **Response Example:**
  ```json
  {
    "total": 2,
    "open": 1,
    "assigned": 0,
    "inProgress": 0,
    "resolved": 0,
    "closed": 1,
    "cancelled": 0,
    "active": 1,
    "awaitingFeedback": 0,
    "feedbackSubmitted": 1,
    "byStatus": {
      "OPEN": 1,
      "ASSIGNED": 0,
      "IN_PROGRESS": 0,
      "RESOLVED": 0,
      "CLOSED": 1,
      "CANCELLED": 0
    },
    "byPriority": {
      "LOW": 1,
      "MEDIUM": 0,
      "HIGH": 0
    }
  }
  ```

#### B. Technician Dashboard
- **Route:** `GET /api/reports/technician` (also via `GET /api/dashboard`)
- **Access:** `TECHNICIAN` only.
- **Scoping:** Scoped strictly to the authenticated technician.
- **Response Example:**
  ```json
  {
    "technicianId": 3,
    "fullName": "Technician Electrical & IT",
    "supportedCategoryIds": [1, 3],
    "assigned": 0,
    "inProgress": 0,
    "activeWorkload": 0,
    "maxCapacity": 3,
    "availableCapacity": 3,
    "resolved": 0,
    "closed": 1,
    "totalCompleted": 1,
    "feedbackCount": 1,
    "averageRating": 5,
    "byStatus": {
      "ASSIGNED": 0,
      "IN_PROGRESS": 0,
      "RESOLVED": 0,
      "CLOSED": 1
    }
  }
  ```

#### C. Dispatcher Operational Dashboard
- **Route:** `GET /api/reports/dispatcher` (also via `GET /api/dashboard`)
- **Access:** `DISPATCHER` only.
- **Scoping:** System-wide metrics across all requests, categories, and technicians.
- **Response Example:**
  ```json
  {
    "totalRequests": 2,
    "byStatus": {
      "OPEN": 0,
      "ASSIGNED": 0,
      "IN_PROGRESS": 0,
      "RESOLVED": 0,
      "CLOSED": 2,
      "CANCELLED": 0
    },
    "byPriority": {
      "LOW": 0,
      "MEDIUM": 1,
      "HIGH": 1
    },
    "byCategory": [
      { "categoryId": 1, "name": "Electrical", "total": 1, "active": 0 },
      { "categoryId": 2, "name": "Plumbing", "total": 1, "active": 0 }
    ],
    "requestsAwaitingAssignment": 0,
    "activeRequests": 0,
    "completedRequests": 2,
    "totalTechnicians": 3,
    "technicians": [
      {
        "id": 3,
        "fullName": "Technician Electrical & IT",
        "email": "tech1@fixflow.com",
        "supportedCategoryIds": [1, 3],
        "activeWorkload": 0,
        "maxCapacity": 3,
        "availableCapacity": 3,
        "resolvedCount": 0,
        "closedCount": 1,
        "totalCompleted": 1,
        "feedbackCount": 1,
        "averageRating": 5
      }
    ]
  }
  ```

#### D. Universal Dashboard Endpoint
- **Route:** `GET /api/dashboard`
- **Access:** Any authenticated user.
- **Behavior:** Automatically dispatches and serves the Requester, Technician, or Dispatcher dashboard based on `user.role`.

---

### 4. Technician Rating & Metric Formulas

| Metric | Formula / Calculation | Notes |
|--------|-----------------------|-------|
| **Feedback Count** | `COUNT(Feedback WHERE technicianId = tech.id)` | Filtered by technician ID |
| **Average Rating** | `ROUND(SUM(rating) / feedbackCount, 2)` | Rounded to 2 decimal places; returns `null` if feedback count is 0 |
| **Active Workload** | `COUNT(Requests WHERE assignedTechnicianId = tech.id AND status IN ('ASSIGNED', 'IN_PROGRESS'))` | Max limit: 3 jobs |
| **Available Capacity** | `MAX(0, 3 - activeWorkload)` | Unused job slots |
| **Completed Work** | `COUNT(Requests WHERE resolvedByTechnicianId = tech.id AND status IN ('RESOLVED', 'CLOSED'))` | Preserved across closure |
| **Final Attribution** | Feedback is linked to `resolvedByTechnicianId`, never to prior rejected assignees | Verified on reassignment |

---

## Request Tracing, Middleware & Response Interceptor (Phase 6)

### 1. Request Logging & Tracking Middleware
- **Middleware:** `RequestLoggingMiddleware` (`src/shared/middleware/request-logging.middleware.ts`)
- **Behavior:**
  - Evaluates every incoming request globally.
  - Automatically generates a unique UUID `requestId` (or propagates an incoming `X-Request-Id` header).
  - Injects `requestId` into the request context and sets the response header:
    ```http
    X-Request-Id: 3d50df5b-6f8e-4a6c-9a4f-019d08e5c3e7
    ```
  - Upon response finish (`res.on('finish')`), logs the request execution:
    ```text
    [HTTP] [POST] /api/requests 201 - 12ms [Request-ID: 3d50df5b-6f8e-4a6c-9a4f-019d08e5c3e7]
    ```
  - **Privacy Guard:** Never logs sensitive credentials, password strings, authorization headers, or token values. Captures both successful responses (200, 201) and rejected requests (400, 401, 403, 404, 409).

### 2. Response Transformation Interceptor
- **Interceptor:** `TransformInterceptor` (`src/shared/interceptors/transform.interceptor.ts`)
- **Behavior:**
  - Registered globally with `APP_INTERCEPTOR`, so every successful JSON endpoint uses this response contract (including health and authentication endpoints).
  - Envelopes successful JSON responses into the assignment-defined contract:
    ```json
    {
      "success": true,
      "data": { ... },
      "requestId": "3d50df5b-6f8e-4a6c-9a4f-019d08e5c3e7"
    }
    ```
  - Preserves underlying HTTP status codes (e.g. 200, 201).
  - Guarantees zero double-wrapping.
  - Does NOT convert HTTP errors or exceptions into success responses (errors cleanly return standard NestJS HTTP status bodies).

### 3. Lifecycle Evidence & Pipeline Execution
An instrumented protected route is provided at:
```http
GET /api/lifecycle/instrumented/:id
```
Bound with:
1. `RequestLoggingMiddleware` (global — generates a fresh `X-Request-Id` per request and logs sanitized path, status, duration)
2. `JwtAuthGuard` (route level — validates Bearer JWT)
3. `RolesGuard` (route level — checks `@Roles(...)`)
4. `TransformInterceptor` (global via `APP_INTERCEPTOR` — entry before pipes, wraps `{ success: true, data, requestId }` on success, propagates errors unchanged)
5. `InstrumentedParseIntPipe` (parameter level on `:id` — validates integer route param)
6. `LifecycleController` + `RequestsService.findOne` (enforces record-level ownership/assignment authorization)

**Pipeline Execution Order and Early-Exit Behavior:**
- **Success Case (200 OK):**
  `Middleware -> JwtAuthGuard -> RolesGuard -> TransformInterceptor (entry) -> InstrumentedParseIntPipe -> LifecycleController -> RequestsService -> TransformInterceptor (response transformation) -> Middleware finish log`.
- **Authentication Failure (401 Unauthorized):**
  Missing or invalid JWT token is caught by `JwtAuthGuard`. Request exits immediately with HTTP 401; `RolesGuard`, `TransformInterceptor`, `InstrumentedParseIntPipe`, `LifecycleController`, and `RequestsService` are **skipped**. Middleware finish log records `401`.
- **Validation Failure (400 Bad Request):**
  Passing a non-integer parameter (e.g., `/api/lifecycle/instrumented/abc`) passes `JwtAuthGuard` and `RolesGuard`, enters `TransformInterceptor`, and is rejected by `InstrumentedParseIntPipe`. `LifecycleController`, `RequestsService`, and `TransformInterceptor` success transformation are **skipped**; `TransformInterceptor` error propagation passes the HTTP 400 exception through, and Middleware finish log records `400`.

---

## Postman Collection & Automated Testing (Phase 7)

FixFlow includes a complete, production-grade Postman Collection v2.1 and local environment file in the `postman/` directory:

- **Collection:** `postman/FixFlow.postman_collection.json` (66 requests across 13 folders)
- **Environment:** `postman/FixFlow.local.postman_environment.json` (`baseUrl: http://localhost:3000/api`)

### Running the Postman Collection with Newman

You can execute the entire Postman collection against the local API with automated assertions via **Newman**:

```powershell
# Convenience runner: uses the DATABASE_URL from .env and port 3000
powershell -ExecutionPolicy Bypass -File scripts/run-postman-tests.ps1

# Run against an already-running API
npm run test:postman
```

The collection creates and updates records. For a safe isolated run, create a
fresh disposable PostgreSQL database in pgAdmin, set `DATABASE_URL` in the
server process to that database (leave `.env` pointing to your normal `fixflow`
database), and start the API on port 3001:

```powershell
# In the API terminal; enter the local test-database URL without sharing it
$env:PORT = "3001"
$env:DATABASE_URL = "postgresql://<local-user>:<local-password>@localhost:5432/<fresh-test-database>"
npm run start:dev

# In a second terminal
npm run test:postman -- --env-var "baseUrl=http://localhost:3001/api"
```

The completed `fixflow_postman` database already contains the last test run;
use a new empty test database for another full run rather than dropping or
resetting `fixflow`.

**Newman Test Results:**
- **66 requests** executed across 13 folders
- **100 assertions** evaluated with **0 failures**
- Total execution time: **10.6 seconds**
- Complete execution log in `docs/postman-test-report.md`.

---

## Documentation Library

Detailed engineering documentation is available in the `docs/` directory:
- [requirements-audit.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/requirements-audit.md) — 100-mark rubric audit mapping all 32 assessable requirements.
- [api-inventory.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/api-inventory.md) — Complete endpoint catalog with DTOs, parameters, and status codes.
- [security-audit.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/security-audit.md) — RBAC, ownership checks, password hashing, and dependency vulnerability report.
- [test-summary.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/test-summary.md) — Comprehensive breakdown of all 168 automated Jest/Supertest tests.
- [implementation-evidence.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/implementation-evidence.md) — Live API checks and implementation verification evidence.
- [postman-test-report.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/postman-test-report.md) — Full Newman CLI execution output and test metrics.
- [api-documentation.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/api-documentation.md) — Complete REST API reference manual.
- [demo-guide.md](file:///C:/Users/Ali/Desktop/FixFlow/docs/demo-guide.md) — Viva presentation script and likely viva questions & answers.

---

## HTTP Status Codes & Error Behavior

| HTTP Code | Condition |
|-----------|-----------|
| `200 OK` | Successful read, update, or action response |
| `201 Created` | Successful creation of a new user, category, or service request |
| `400 Bad Request` | DTO validation failure, missing required fields, non-whitelisted properties, invalid pagination |
| `401 Unauthorized` | Missing, expired, or cryptographically invalid JWT token; invalid login credentials |
| `403 Forbidden` | Insufficient role permissions or accessing another user's private records |
| `404 Not Found` | Non-existent category or service request ID |
| `409 Conflict` | Duplicate email/category name, exceeding active request limit (max 5), prohibited state transitions |

---

## Project Structure

```
FixFlow/
├── src/
│   ├── app.module.ts              # Root NestJS module
│   ├── main.ts                    # Application bootstrap
│   ├── seed.ts                    # Standalone seed CLI script
│   ├── auth/                      # Authentication & Authorization (Phase 2)
│   │   ├── auth.controller.ts     # /api/auth endpoints (register, login, me)
│   │   ├── auth.service.ts        # Registration, login, JWT issuance, bcrypt
│   │   ├── auth.module.ts         # Passport & JwtModule configuration
│   │   ├── authorization.service.ts # Reusable ownership & access assertion
│   │   ├── decorators/
│   │   │   ├── roles.decorator.ts # @Roles() metadata decorator
│   │   │   └── current-user.decorator.ts # @CurrentUser() param decorator
│   │   ├── dto/
│   │   │   ├── register.dto.ts    # Validates registration body & password rules
│   │   │   ├── login.dto.ts       # Validates login credentials
│   │   │   └── auth-response.dto.ts
│   │   ├── guards/
│   │   │   ├── jwt-auth.guard.ts  # JWT validation guard (401 on failure)
│   │   │   └── roles.guard.ts     # Role checking guard (403 on forbidden)
│   │   ├── strategies/
│   │   │   └── jwt.strategy.ts    # Passport JWT strategy verifying sub & signature
│   │   └── index.ts
│   ├── categories/                # Category Module (Phase 3)
│   │   ├── categories.controller.ts # GET/POST/PATCH/DELETE /api/categories
│   │   ├── categories.service.ts  # Category CRUD with duplicate checks & soft-deactivation
│   │   ├── categories.module.ts
│   │   ├── dto/
│   │   │   ├── create-category.dto.ts
│   │   │   └── update-category.dto.ts
│   │   └── index.ts
│   ├── health/                    # Diagnostic health endpoint
│   │   ├── health.controller.ts   # GET /api/health -> { "status": "ok" }
│   │   ├── health.module.ts
│   │   └── index.ts
│   ├── lifecycle/                 # Request Lifecycle & Interceptor Module (Phase 6)
│   │   ├── lifecycle.controller.ts # GET /api/lifecycle/instrumented/:id
│   │   ├── lifecycle.module.ts
│   │   └── index.ts
│   ├── reports/                   # Dashboard & reporting module (Phase 5)
│   │   ├── reports.controller.ts  # /api/reports (requester, technician, dispatcher)
│   │   ├── dashboard.controller.ts # GET /api/dashboard (role-dispatched)
│   │   ├── reports.service.ts     # Aggregates real-time stats & technician metrics
│   │   ├── reports.interface.ts   # Typed report data contracts
│   │   ├── reports.module.ts
│   │   └── index.ts
│   ├── requests/                  # Service Requests Module (Phase 3, 4 & 5)
│   │   ├── requests.controller.ts # CRUD, dispatch, & feedback endpoints
│   │   ├── requests.service.ts    # Lifecycle state machine, dispatch, feedback
│   │   ├── requests.module.ts
│   │   ├── dto/
│   │   │   ├── create-request.dto.ts
│   │   │   ├── update-request.dto.ts
│   │   │   ├── query-requests.dto.ts
│   │   │   ├── request-response.dto.ts
│   │   │   ├── assign-technician.dto.ts # Phase 4: technician ID validation
│   │   │   ├── resolve-request.dto.ts   # Phase 4: resolution note (20-1000 chars)
│   │   │   ├── reopen-request.dto.ts    # Phase 4: reopen reason (10-500 chars)
│   │   │   ├── reject-assignment.dto.ts # Phase 4: optional rejection reason
│   │   │   └── submit-feedback.dto.ts   # Phase 5: rating 1-5 & optional comment
│   │   └── index.ts
│   ├── shared/                    # Domain models, enums, utilities, middleware
│   │   ├── enums/                 # UserRole, RequestStatus, RequestPriority
│   │   ├── models/                # User, SafeUser, Category, ServiceRequest, Feedback
│   │   ├── middleware/            # RequestLoggingMiddleware (X-Request-Id & sanitization)
│   │   ├── interceptors/          # TransformInterceptor ({ success, data, requestId })
│   │   ├── utils/
│   │   │   └── user.util.ts       # sanitizeUser() helper
│   │   └── index.ts
│   ├── storage/                   # Storage abstraction and providers
│   │   ├── in-memory.store.ts     # In-memory test provider
│   │   ├── postgres.store.ts      # PostgreSQL queries, migrations & transactions
│   │   ├── storage.module.ts      # @Global() module providing FIXFLOW_STORE
│   │   ├── store.interface.ts     # IFixFlowStore & ITransaction contracts
│   │   ├── store.token.ts         # FIXFLOW_STORE injection token constant
│   │   └── index.ts
│   └── users/                     # Users module & seeding
│       ├── users.service.ts       # User lookup & query helpers
│       ├── seed.service.ts        # Automated demonstration account seeder
│       ├── users.module.ts
│       └── index.ts
├── docs/                          # Comprehensive assignment audit & documentation (Phase 6 & 7)
│   ├── requirements-audit.md      # Line-by-line 100-mark rubric audit (32/32 PASS)
│   ├── api-inventory.md           # Complete catalog of all endpoints, DTOs & status codes
│   ├── security-audit.md          # RBAC, ownership, JWT, sanitization & npm audit report
│   ├── test-summary.md            # Execution breakdown of all 168 automated tests
│   ├── postman-test-report.md     # Newman CLI execution results (66/66 requests, 100/100 assertions)
│   ├── api-documentation.md       # Comprehensive REST API reference manual
│   └── demo-guide.md              # University project viva guide and likely questions & answers
├── postman/                       # Postman Collection & Environment (Phase 7)
│   ├── FixFlow.postman_collection.json # 66 requests across 13 organized folders
│   └── FixFlow.local.postman_environment.json # Environment configuration (baseUrl: http://localhost:3000/api)
├── scripts/                       # Automated runner scripts
│   └── run-postman-tests.ps1      # Background server starter, Newman test runner & clean stopper
├── database/
│   └── migrations/
│       └── 001_initial_schema.sql # Relational schema for FixFlow domain entities
├── test/
│   ├── app.spec.ts                # Phase 1 tests (22 tests)
│   ├── auth.spec.ts               # Phase 2 tests (24 tests covering 16 scenarios)
│   ├── requests-and-categories.spec.ts # Phase 3 tests (32 tests covering 32 scenarios)
│   ├── dispatch-workflow.spec.ts  # Phase 4 tests (35 tests covering dispatch & lifecycle)
│   ├── feedback-and-dashboards.spec.ts # Phase 5 tests (35 tests covering feedback & reports)
│   └── lifecycle-and-security.spec.ts  # Phase 6 tests (15 tests covering middleware & scenarios)
├── .env                           # Environment settings (git-ignored)
├── .env.example                   # Environment template
├── .gitignore                     # Git ignore rules
├── jest.config.js                 # Jest testing configuration
├── nest-cli.json                  # Nest CLI configuration
├── package.json                   # Dependencies and npm scripts
├── tsconfig.json                  # TypeScript compiler settings
└── README.md                      # Complete system documentation
```

---

## Phase Implementation Status

- [x] **Phase 1: Project Setup, Architecture & In-Memory Storage** (Completed)
- [x] **Phase 2: Authentication & Role-Based Access Control** (Completed)
- [x] **Phase 3: Service Catalog & Service Request CRUD** (Completed)
- [x] **Phase 4: Dispatch Workflow & Technician Assignment** (Completed)
- [x] **Phase 5: Feedback, Ratings, Dashboards & Technician Metrics** (Completed)
- [x] **Phase 6: Complete Assignment Audit, Security Hardening & Integration Testing** (Completed)
- [x] **Phase 7: Postman Collection, Automated API Testing & Final Documentation** (Completed)
- [x] **Phase 8: Final Packaging & Submission Verification** (Completed)
- [x] **Phase 9: Final Independent Compliance Audit, Security/DTO Hardening & Submission Package** (Completed)
- [x] **Phase 10: PostgreSQL Persistence & Database Integration** (verified locally; compare against the original Assignment 2 schema if available)

---

## Known Limitations & Acknowledgements

- **Database configuration:** Runtime startup requires an existing PostgreSQL database and a valid `DATABASE_URL`. Set `STORAGE_DRIVER=memory` only when intentionally running without persistence.
- **Reopening Capacity Rule:** `RESOLVED` is an active status, so reopening a `RESOLVED` request checks whether other active requests for that requester are `< 5` (keeping total active requests ≤ 5 while rejecting reopening if `>= 5` other active requests exist).
- **AI Assistance & External Tools Acknowledgement:** Developed using NestJS, TypeScript, Passport/JWT, `bcrypt`, `class-validator`, `class-transformer`, Jest, Supertest, and Newman. AI tools (**Antigravity** and **ChatGPT**) were used for planning, architecture review, security/validation auditing, and test scaffolding; all code and tests were reviewed, executed, and verified locally.
