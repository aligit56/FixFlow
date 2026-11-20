# FixFlow — Campus Maintenance and Service Dispatch System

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
| **Jest + Supertest** | Automated unit, integration, and E2E testing |
| **In-Memory Store** | Custom token-injected data store (`FIXFLOW_STORE`) |

## Prerequisites

- **Node.js** ≥ 20 (tested with v24.19.0)
- **npm** ≥ 10 (tested with v11.17.0)
- **Git** (version control)

## Installation & Setup

```powershell
# Navigate to the project folder
cd C:\Users\Ali\Desktop\FixFlow

# Install dependencies
npm install

# Copy environment template
copy .env.example .env
```

### Environment Configuration (`.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP port the server listens on | `3000` |
| `NODE_ENV` | Environment mode | `development` |
| `JWT_SECRET` | Secret key used to sign JWT access tokens | `fixflow-dev-secret-key-2026` |
| `JWT_EXPIRY` | Token lifespan | `1h` |
| `DEMO_PASSWORD` | Default password for seeded accounts | `Password123` |
| `AUTO_SEED` | Auto-seed categories & users on server start | `true` |

## Running the Application

```powershell
# Start development server with hot-reload
npm run start:dev

# Build production bundle
npm run build

# Start production server
npm run start:prod

# Run all automated tests (46 tests)
npm test

# Run tests with code coverage
npm run test:cov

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

When the server starts with `AUTO_SEED=true`, the following demo accounts are immediately available in memory:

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

---

## Authentication Endpoints & PowerShell Examples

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

$token = $loginResponse.accessToken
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
│   ├── categories/                # Category module (Phase 3)
│   ├── health/                    # Diagnostic health endpoint
│   │   ├── health.controller.ts   # GET /api/health -> { "status": "ok" }
│   │   ├── health.module.ts
│   │   └── index.ts
│   ├── reports/                   # Dashboard & reporting module (Phase 6)
│   ├── requests/                  # Maintenance requests module (Phases 4-5)
│   ├── shared/                    # Domain models, enums, utilities
│   │   ├── enums/                 # UserRole, RequestStatus, RequestPriority
│   │   ├── models/                # User, SafeUser, Category, ServiceRequest, etc.
│   │   ├── utils/
│   │   │   └── user.util.ts       # sanitizeUser() helper
│   │   └── index.ts
│   ├── storage/                   # In-memory storage & transaction engine
│   │   ├── in-memory.store.ts     # InMemoryStore with transactions & AsyncMutex
│   │   ├── storage.module.ts      # @Global() module providing FIXFLOW_STORE
│   │   ├── store.interface.ts     # IFixFlowStore & ITransaction contracts
│   │   ├── store.token.ts         # FIXFLOW_STORE injection token constant
│   │   └── index.ts
│   └── users/                     # Users module & seeding
│       ├── users.service.ts       # User lookup & query helpers
│       ├── seed.service.ts        # Automated demonstration account seeder
│       ├── users.module.ts
│       └── index.ts
├── test/
│   ├── app.spec.ts                # Phase 1 tests (22 tests)
│   └── auth.spec.ts               # Phase 2 tests (24 tests covering 16 scenarios)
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
- [ ] **Phase 3: Service Catalog & Category Management** (Upcoming)
- [ ] **Phase 4: Service Request Creation & Scoped Discovery** (Upcoming)
- [ ] **Phase 5: Dispatch Workflow & Repair Lifecycle** (Upcoming)
- [ ] **Phase 6: Dashboards, Operational Metrics & Feedback** (Upcoming)
- [ ] **Phase 7: Request Lifecycle Tracing & Logging** (Upcoming)
- [ ] **Phase 8: Postman Collection, Verification & Final Submission Package** (Upcoming)
