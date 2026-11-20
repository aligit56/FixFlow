# FixFlow — Campus Maintenance and Service Dispatch System

## Assignment Overview

FixFlow is a backend API for managing campus maintenance requests at Air University Islamabad. Built for **CS-301 Full Stack Web Development (Fall 2026) — Assignment 2**.

Campus members submit maintenance requests (broken projector, leaking pipe, etc.), a dispatcher assigns suitable technicians, technicians perform repairs and log progress, and the requester confirms completion and submits feedback.

## Technology Stack

| Technology | Purpose |
|------------|---------|
| **NestJS 12** | Backend framework |
| **TypeScript** | Type-safe language |
| **Node.js 24 LTS** | JavaScript runtime |
| **class-validator** | DTO validation |
| **class-transformer** | Payload transformation |
| **bcrypt** | Password hashing (future phases) |
| **JWT (@nestjs/jwt)** | Authentication tokens (future phases) |
| **Jest + Supertest** | Automated testing |
| **In-Memory Store** | Data storage (custom injection token) |

## Prerequisites

- **Node.js** ≥ 20 (tested with v24.19.0)
- **npm** ≥ 10 (tested with v11.17.0)
- **Git** (optional, for version control)

## Installation

```bash
# Clone or navigate to the project
cd c:\Users\Ali\Desktop\FixFlow

# Install dependencies
npm install

# Copy environment file
copy .env.example .env
```

## Commands

```bash
# Start development server (auto-reload)
npm run start:dev

# Build for production
npm run build

# Start production server
npm run start:prod

# Run tests
npm test

# Run tests with coverage
npm run test:cov

# Run seed script
npm run seed
```

## API Endpoints

### Phase 1

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/health` | Health check — returns `{ "status": "ok" }` |

### Planned (Future Phases)

| Method | Route | Description |
|--------|-------|-------------|
| `POST` | `/api/auth/register` | Register a new requester |
| `POST` | `/api/auth/login` | Login and receive JWT |
| `GET` | `/api/categories` | List active categories |
| `POST` | `/api/categories` | Create category (dispatcher) |
| `PATCH` | `/api/categories/:id` | Update category (dispatcher) |
| `POST` | `/api/requests` | Create service request |
| `GET` | `/api/requests` | List requests (scoped) |
| `GET` | `/api/requests/:id` | Request details (scoped) |
| `PATCH` | `/api/requests/:id` | Edit OPEN request |
| `POST` | `/api/requests/:id/cancel` | Cancel OPEN request |
| `POST` | `/api/requests/:id/assign` | Assign technician (dispatcher) |
| `POST` | `/api/requests/:id/start` | Start work (technician) |
| `POST` | `/api/requests/:id/resolve` | Complete work (technician) |
| `POST` | `/api/requests/:id/close` | Confirm completion (requester) |
| `POST` | `/api/requests/:id/reopen` | Reopen request (requester) |
| `POST` | `/api/requests/:id/feedback` | Submit feedback (requester) |
| `GET` | `/api/dashboard` | Role-specific dashboard |

## Project Structure

```
FixFlow/
├── src/
│   ├── auth/                  # Authentication module (Phase 2)
│   │   ├── auth.module.ts
│   │   └── index.ts
│   ├── categories/            # Category management module (Phase 3)
│   │   ├── categories.module.ts
│   │   └── index.ts
│   ├── health/                # Health check endpoint
│   │   ├── health.controller.ts
│   │   ├── health.module.ts
│   │   └── index.ts
│   ├── reports/               # Dashboard & reports module (Phase 6)
│   │   ├── reports.module.ts
│   │   └── index.ts
│   ├── requests/              # Service request module (Phase 4-5)
│   │   ├── requests.module.ts
│   │   └── index.ts
│   ├── shared/                # Shared types and utilities
│   │   ├── enums/
│   │   │   └── index.ts       # UserRole, RequestStatus, RequestPriority
│   │   ├── models/
│   │   │   └── index.ts       # User, Category, ServiceRequest, etc.
│   │   └── index.ts
│   ├── storage/               # Storage layer (FIXFLOW_STORE)
│   │   ├── in-memory.store.ts # In-memory implementation
│   │   ├── storage.module.ts  # Module registration
│   │   ├── store.interface.ts # Typed storage contract
│   │   ├── store.token.ts     # FIXFLOW_STORE injection token
│   │   └── index.ts
│   ├── users/                 # User management module (Phase 2)
│   │   ├── users.module.ts
│   │   └── index.ts
│   ├── app.module.ts          # Root application module
│   ├── main.ts                # Application bootstrap
│   └── seed.ts                # Database seed script
├── test/
│   └── app.spec.ts            # Phase 1 tests
├── .env                       # Environment variables (not committed)
├── .env.example               # Environment template
├── .gitignore                 # Git ignore rules
├── jest.config.ts             # Jest configuration
├── nest-cli.json              # NestJS CLI configuration
├── package.json               # Dependencies and scripts
├── tsconfig.json              # TypeScript configuration
├── tsconfig.build.json        # Build-specific TS config
└── README.md                  # This file
```

## Phase 1 Implementation Summary

Phase 1 establishes the project foundation:

1. **NestJS application** with global `/api` prefix
2. **Health endpoint** at `GET /api/health`
3. **Six modules**: AuthModule, UsersModule, CategoriesModule, RequestsModule, ReportsModule, StorageModule
4. **Domain enums**: UserRole, RequestStatus, RequestPriority
5. **Data models**: User, Category, ServiceRequest, StatusHistory, Feedback, AssignmentRecord
6. **FIXFLOW_STORE**: Custom injection token with typed interface and in-memory implementation
7. **Transaction support**: Atomic operations with commit/rollback
8. **Snapshot isolation**: All reads return deep copies
9. **Global ValidationPipe**: transform, whitelist, forbidNonWhitelisted
10. **Automated tests**: 20+ tests covering bootstrap, storage, transactions, and replaceability

## Demonstration Accounts (Future Phases)

Will be created via `npm run seed`:

| Role | Email | Password |
|------|-------|----------|
| Dispatcher | dispatcher@fixflow.com | (seeded) |
| Technician 1 | tech1@fixflow.com | (seeded) |
| Technician 2 | tech2@fixflow.com | (seeded) |
| Technician 3 | tech3@fixflow.com | (seeded) |
| Requester 1 | requester1@fixflow.com | (seeded) |
| Requester 2 | requester2@fixflow.com | (seeded) |

## Storage Limitation

> ⚠️ FixFlow uses **in-memory storage**. All data is lost when the application restarts. Use `npm run seed` to repopulate demonstration data after each restart.

## Known Limitations

- No persistent database — data lives only in memory
- No authentication or authorization yet (Phase 2)
- No business workflows yet (Phases 3-7)
- Concurrency protection is single-process only (no clustering)

## Tested With

- Node.js v24.19.0
- npm v11.17.0
- NestJS 12
- Windows 11
