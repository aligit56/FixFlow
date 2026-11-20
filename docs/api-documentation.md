# FixFlow — Official REST API Documentation

> Complete API reference manual for FixFlow Campus Maintenance and Service Dispatch System.  
> Base URL: `http://localhost:3000/api`

Every successful JSON response is globally wrapped as `{ "success": true, "data": ..., "requestId": "..." }`. Response examples below show the value inside `data`; error responses keep NestJS's standard error format.

---

## 1. System & Health

### `GET /api/health`
- **Description:** Basic diagnostic endpoint to check if the server is healthy.
- **Access:** Public.
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": { "status": "ok" },
    "requestId": "<request-id>"
  }
  ```

---

## 2. Authentication (`/api/auth`)

### `POST /api/auth/register`
- **Description:** Public registration endpoint. Always creates a user with `REQUESTER` role.
- **Access:** Public.
- **Request Body:**
  ```json
  {
    "fullName": "Muhammad Ali",
    "email": "ali@fixflow.com",
    "password": "Password123"
  }
  ```
- **Validation Rules:**
  - `fullName`: 3–80 characters.
  - `email`: Valid email format (normalized to lowercase and trimmed).
  - `password`: 8–72 characters, >=1 letter and >=1 digit (never trimmed).
  - Rejects unrecognized fields (`role`, `id`) with `400 Bad Request`.
- **Response `201 Created`:**
  ```json
  {
    "id": 7,
    "fullName": "Muhammad Ali",
    "email": "ali@fixflow.com",
    "role": "REQUESTER",
    "supportedCategoryIds": [],
    "createdAt": "2026-11-20T20:00:00.000Z"
  }
  ```
- **Errors:** `400 Bad Request` (validation error), `409 Conflict` (duplicate email).

### `POST /api/auth/login`
- **Description:** Authenticates user credentials and returns a signed JWT access token.
- **Access:** Public.
- **Request Body:**
  ```json
  {
    "email": "requester1@fixflow.com",
    "password": "Password123"
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "fullName": "Requester One",
      "email": "requester1@fixflow.com",
      "role": "REQUESTER",
      "supportedCategoryIds": [],
      "createdAt": "2026-11-20T18:00:00.000Z"
    }
  }
  ```
- **Errors:** `400 Bad Request` (missing fields), `401 Unauthorized` (bad credentials).

### `GET /api/auth/me`
- **Description:** Returns safe user profile for currently authenticated caller.
- **Access:** `Bearer <JWT>` (`REQUESTER`, `TECHNICIAN`, `DISPATCHER`).
- **Response `200 OK`:** SafeUser object without `passwordHash`.
- **Errors:** `401 Unauthorized`.

---

## 3. Categories (`/api/categories`)

### `GET /api/categories`
- **Description:** List active maintenance categories.
- **Access:** Any authenticated user.
- **Response `200 OK`:**
  ```json
  [
    {
      "id": 1,
      "name": "Electrical",
      "description": "Electrical wiring, switches, lighting, and power outlets",
      "isActive": true
    }
  ]
  ```

### `POST /api/categories`
- **Description:** Create a new maintenance category.
- **Access:** `DISPATCHER` only.
- **Request Body:**
  ```json
  {
    "name": "HVAC",
    "description": "Heating, ventilation, and air conditioning equipment"
  }
  ```
- **Validation Rules:**
  - `name`: 3–50 characters (unique, case-insensitive).
  - `description`: 10–300 characters.
- **Response `201 Created`:** Category object with `isActive: true`.
- **Errors:** `400 Bad Request`, `403 Forbidden` (non-dispatcher), `409 Conflict` (duplicate name).

### `PATCH /api/categories/:id`
- **Description:** Update category name, description, or soft-deactivate via `isActive: false`.
- **Access:** `DISPATCHER` only.
- **Errors:** `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `409 Conflict`.

---

## 4. Service Requests (`/api/requests`)

### `POST /api/requests`
- **Description:** Submit a new maintenance complaint. Automatically assigned `status: "OPEN"` and caller as `requesterId`.
- **Access:** `REQUESTER` only.
- **Request Body:**
  ```json
  {
    "title": "Air Conditioner Leaking",
    "description": "Water is dripping from the indoor fan unit onto desk 12",
    "categoryId": 1,
    "building": "Engineering Block A",
    "room": "301",
    "priority": "HIGH"
  }
  ```
- **Validation Rules:**
  - `title`: 5–100 characters.
  - `description`: 20–1000 characters.
  - `categoryId`: Positive integer referring to active category.
  - `building`: 2–80 characters.
  - `room`: 1–30 characters.
  - `priority`: `LOW`, `MEDIUM`, or `HIGH`.
  - Rejects non-whitelisted fields (`status`, `requesterId`, `id`) with `400`.
- **Business Rule:** Requester can have at most **5 active requests** (anything not `CLOSED` or `CANCELLED`).
- **Response `201 Created`:** Populated `RequestDetailResponse`.
- **Errors:** `400 Bad Request`, `403 Forbidden`, `409 Conflict` (active limit exceeded).

### `GET /api/requests`
- **Description:** Scoped list of requests with search, filtering, and pagination.
- **Access:** Scoped by role:
  - `REQUESTER`: Own requests only (`requesterId === caller.id`).
  - `TECHNICIAN`: Assigned requests only (`assignedTechnicianId === caller.id`).
  - `DISPATCHER`: System-wide requests.
- **Query Parameters:**
  - `search` (string): Title keyword (case-insensitive).
  - `status` (enum): `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`, `CANCELLED`.
  - `priority` (enum): `LOW`, `MEDIUM`, `HIGH`.
  - `categoryId` (int): Category ID.
  - `building` (string): Building name.
  - `page` (int, default: 1): Page number (>= 1).
  - `limit` (int, default: 10, max: 50): Page size.
- **Response `200 OK`:**
  ```json
  {
    "items": [ ... ],
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
  ```

### `GET /api/requests/:id`
- **Description:** Retrieve details of a request, including category, assignment records, and status history.
- **Access:** Dispatcher, owning requester, or assigned technician.
- **Response `200 OK`:** `RequestDetailResponse`.
- **Errors:** `400 Bad Request` (malformed ID), `403 Forbidden` (unrelated user), `404 Not Found`.

### `PATCH /api/requests/:id`
- **Description:** Edit details of a request. Only permitted while status is `OPEN`.
- **Access:** Owning `REQUESTER` only.
- **Errors:** `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (not OPEN).

### `POST /api/requests/:id/cancel`
- **Description:** Cancel an `OPEN` request. Status changes to `CANCELLED`.
- **Access:** Owning `REQUESTER` only.
- **Errors:** `403 Forbidden`, `409 Conflict` (not OPEN).

---

## 5. Dispatch & Lifecycle (`/api/requests/:id/...`)

### `POST /api/requests/:id/assign`
- **Description:** Assign an `OPEN` request to an eligible technician. Status -> `ASSIGNED`.
- **Access:** `DISPATCHER` only.
- **Request Body:** `{ "technicianId": 3 }`
- **Rules:**
  - Request must be in `OPEN` status.
  - Technician must exist, have role `TECHNICIAN`, and support the request category.
  - Technician must have fewer than **3 active jobs** (`ASSIGNED` or `IN_PROGRESS`).
- **Response `200 OK`:** Updated request.
- **Errors:** `400 Bad Request` (incompatible category), `403 Forbidden`, `404 Not Found`, `409 Conflict` (already assigned or tech at capacity).

### `POST /api/requests/:id/accept`
- **Description:** Technician acknowledges assignment.
- **Access:** Assigned `TECHNICIAN` only.
- **Response `200 OK`:** Updated request with audit log.

### `POST /api/requests/:id/reject`
- **Description:** Technician rejects assignment. Status reverts to `OPEN`, `assignedTechnicianId` cleared to `null`, technician capacity released.
- **Access:** Assigned `TECHNICIAN` only.
- **Request Body (Optional):** `{ "reason": "Called to emergency repairs elsewhere" }`
- **Response `200 OK`:** Reverted request.

### `POST /api/requests/:id/start`
- **Description:** Technician starts repair work. Status -> `IN_PROGRESS`.
- **Access:** Assigned `TECHNICIAN` only.
- **Response `200 OK`:** Updated request.

### `POST /api/requests/:id/resolve`
- **Description:** Technician completes repair. Status -> `RESOLVED`. Releases technician capacity. Preserves `resolvedByTechnicianId`.
- **Access:** Assigned `TECHNICIAN` only.
- **Request Body:** `{ "resolutionNote": "Replaced bad capacitor and tested voltage." }` (20–1000 chars).
- **Response `200 OK`:** Updated request.

### `POST /api/requests/:id/close`
- **Description:** Requester confirms repair and closes ticket. Status -> `CLOSED` (terminal).
- **Access:** Owning `REQUESTER` only.
- **Response `200 OK`:** Updated request.

### `POST /api/requests/:id/reopen`
- **Description:** Requester reopens a resolved ticket if issue persists. Status -> `OPEN`, `assignedTechnicianId` cleared to `null`.
- **Access:** Owning `REQUESTER` only.
- **Request Body:** `{ "reason": "Equipment stopped working again after 2 hours." }` (10–500 chars).
- **Rule:** Re-checks active request limit (fails with `409` if requester already has 5 active requests).
- **Response `200 OK`:** Reopened request.

### `GET /api/requests/:id/history`
- **Description:** Chronological audit history of all status changes.
- **Access:** Dispatcher, owner Requester, or assigned Technician.
- **Response `200 OK`:** `StatusHistory[]`.

---

## 6. Feedback & Ratings

### `POST /api/requests/:id/feedback`
- **Description:** Submit satisfaction rating and optional comment after request is `CLOSED`.
- **Access:** Owning `REQUESTER` only.
- **Request Body:**
  ```json
  {
    "rating": 5,
    "comment": "Quick and clean fix, thank you!"
  }
  ```
- **Validation Rules:**
  - `rating`: Integer 1 to 5 (`@IsInt()`, `@Min(1)`, `@Max(5)`).
  - `comment`: Optional string up to 500 characters.
- **Rules:**
  - Request must be in `CLOSED` status (`409 Conflict` if not).
  - Duplicate feedback rejected with `409 Conflict`.
  - Automatically attributed to `resolvedByTechnicianId`.
- **Response `201 Created`:** Feedback object.

### `GET /api/requests/:id/feedback`
- **Description:** Retrieve feedback record for a request.
- **Access:** Dispatcher, owner Requester, or assigned/resolved Technician.
- **Response `200 OK`:** Feedback object.

---

## 7. Dashboards & Reports

### `GET /api/reports/requester`
- **Description:** Requester personal dashboard with request status and priority breakdown.
- **Access:** `REQUESTER` only.

### `GET /api/reports/technician`
- **Description:** Technician workload, capacity (`3 - workload`), completed jobs, and average feedback rating.
- **Access:** `TECHNICIAN` only.

### `GET /api/reports/dispatcher`
- **Description:** System-wide operational dashboard with status/category counts and technician performance tables.
- **Access:** `DISPATCHER` only.

### `GET /api/dashboard`
- **Description:** Universal dashboard route automatically returning caller's role-specific summary.
- **Access:** Any authenticated user.

---

## 8. Cross-Cutting & Lifecycle Tracing

### `GET /api/lifecycle/instrumented/:id`
- **Description:** Protected lifecycle route demonstrating the globally registered `TransformInterceptor`.
- **Response Header:** `X-Request-Id: <UUID>` on all responses.
