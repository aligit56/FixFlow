# FixFlow — Postman & Newman Automated Test Report

> **Course:** Full Stack Web Development (CS-301) · Air University Islamabad  
> **System:** FixFlow — Campus Maintenance and Service Dispatch System  
> **Tool:** Postman Collection v2.1 + Newman CLI 6.2.3  
> **Test Date:** December 12, 2026 · PostgreSQL test database `fixflow_postman`

---

## 1. Newman Execution Summary

```text
┌─────────────────────────┬───────────────────┬──────────────────┐
│                         │          executed │           failed │
├─────────────────────────┼───────────────────┼──────────────────┤
│              iterations │                 1 │                0 │
├─────────────────────────┼───────────────────┼──────────────────┤
│                requests │                66 │                0 │
├─────────────────────────┼───────────────────┼──────────────────┤
│            test-scripts │                66 │                0 │
├─────────────────────────┼───────────────────┼──────────────────┤
│      prerequest-scripts │                 0 │                0 │
├─────────────────────────┼───────────────────┼──────────────────┤
│              assertions │               100 │                0 │
├─────────────────────────┴───────────────────┴──────────────────┤
│ total run duration: 10.6s                                      │
├────────────────────────────────────────────────────────────────┤
│ total data received: 28.95kB (approx)                          │
├────────────────────────────────────────────────────────────────┤
│ average response time: 55ms                                    │
└────────────────────────────────────────────────────────────────┘
```

- **Total Requests Executed:** **66**
- **Total Assertions Run:** **100**
- **Passed Assertions:** **100 (100%)**
- **Failed Assertions:** **0 (0%)**
- **Total Run Duration:** 10.6 seconds

---

## 2. Test Folder Breakdown

| # | Folder Name | Requests | Assertions | Status |
|---|---|---|---|---|
| **01** | Health and System | 1 | 3 | **PASS** |
| **02** | Authentication | 10 | 17 | **PASS** |
| **03** | Users and Profiles | 3 | 4 | **PASS** |
| **04** | Categories | 6 | 9 | **PASS** |
| **05** | Service Requests | 6 | 10 | **PASS** |
| **06** | Dispatch and Assignment | 6 | 7 | **PASS** |
| **07** | Technician Workflow | 5 | 7 | **PASS** |
| **08** | Request Lifecycle & Closure | 7 | 10 | **PASS** |
| **09** | Status History | 3 | 4 | **PASS** |
| **10** | Feedback and Ratings | 6 | 8 | **PASS** |
| **11** | Dashboards and Reports | 5 | 9 | **PASS** |
| **12** | Validation and Error Scenarios | 4 | 4 | **PASS** |
| **13** | Lifecycle and Cross-Cutting | 4 | 8 | **PASS** |
| **Total** | **13 Folders** | **66** | **100** | **100% PASS** |

---

## 3. Automated Flow Verification Highlights

1. **Authentication:**
   - Dynamic JWT token extraction and environment propagation (`requesterToken`, `technicianToken`, `dispatcherToken`, `tech2Token`, `tech3Token`, `requester2Token`).
   - Role enforcement and passwordHash protection verified.
2. **Category & Request Linking:**
   - Category creation captured `newCategoryId` dynamically.
   - Request creation captured `requestId` dynamically, passed cleanly across assignment, start, resolve, close, and feedback.
3. **Dispatch & Workflow Integrity:**
   - Category matching enforced (`tech2` rejected for Electrical request; `tech1` accepted).
   - Capacity limits and transition ordering enforced.
4. **Lifecycle & Response Enveloping:**
   - Verified that `X-Request-Id` is attached on every single response (success, 401, 400, 404, 409).
   - Verified that instrumented route wraps responses in `{ success: true, data, requestId }`.

---

## 4. Execution Commands

```powershell
# Run using the automated background runner (starts server, runs Newman, stops server):
powershell -ExecutionPolicy Bypass -File scripts/run-postman-tests.ps1

# Run directly against an already running server:
npm run test:postman
```
