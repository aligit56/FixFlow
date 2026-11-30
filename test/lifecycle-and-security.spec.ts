// ============================================
// Phase 6 Test Suite: Lifecycle, Security, Middleware & Integration Hardening
// ============================================

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, IFixFlowStore } from '../src/storage';
import { RequestPriority, RequestStatus, UserRole } from '../src/shared/enums';
import { SeedService } from '../src/users/seed.service';
import { getLifecycleTrace } from '../src/shared/utils/lifecycle-trace';

describe('Phase 6 — Lifecycle, Security, Middleware & Integration Hardening', () => {
  jest.setTimeout(30000);

  let app: INestApplication;
  let server: any;
  let store: IFixFlowStore;
  let seedService: SeedService;

  let dispatcherToken: string;
  let requester1Token: string;
  let requester2Token: string;
  let tech1Token: string;
  let tech3Token: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    server = app.getHttpAdapter().getInstance();
    store = moduleFixture.get<IFixFlowStore>(FIXFLOW_STORE);
    seedService = moduleFixture.get<SeedService>(SeedService);

    await seedService.seed(true);

    const dLog = await request(server).post('/api/auth/login').send({
      email: 'dispatcher@fixflow.com',
      password: 'Password123',
    });
    dispatcherToken = dLog.body.data.accessToken;

    const r1Log = await request(server).post('/api/auth/login').send({
      email: 'requester1@fixflow.com',
      password: 'Password123',
    });
    requester1Token = r1Log.body.data.accessToken;

    const r2Log = await request(server).post('/api/auth/login').send({
      email: 'requester2@fixflow.com',
      password: 'Password123',
    });
    requester2Token = r2Log.body.data.accessToken;

    const t1Log = await request(server).post('/api/auth/login').send({
      email: 'tech1@fixflow.com',
      password: 'Password123',
    });
    tech1Token = t1Log.body.data.accessToken;

    const t3Log = await request(server).post('/api/auth/login').send({
      email: 'tech3@fixflow.com',
      password: 'Password123',
    });
    tech3Token = t3Log.body.data.accessToken;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await seedService.seed(true);
  });

  // ==========================================
  // Section 6: Middleware & Response Interceptor (1 - 5)
  // ==========================================
  describe('Request Logging Middleware & Response Transformation', () => {
    it('1. Middleware generates X-Request-Id header on all responses', async () => {
      const res = await request(server).get('/api/health').expect(200);

      expect(res.headers['x-request-id']).toBeDefined();
      expect(res.headers['x-request-id'].length).toBeGreaterThan(10);
    });

    it('2. Middleware generates a fresh unique X-Request-Id for every incoming request', async () => {
      const customId = 'custom-audit-uuid-12345';
      const res1 = await request(server)
        .get('/api/health')
        .set('X-Request-Id', customId)
        .expect(200);
      const res2 = await request(server)
        .get('/api/health')
        .set('X-Request-Id', customId)
        .expect(200);

      expect(res1.headers['x-request-id']).toBeDefined();
      expect(res1.headers['x-request-id']).not.toBe(customId);
      expect(res2.headers['x-request-id']).toBeDefined();
      expect(res2.headers['x-request-id']).not.toBe(res1.headers['x-request-id']);
    });

    it('3. Middleware attaches X-Request-Id even on rejected requests (401, 400)', async () => {
      const errRes = await request(server)
        .get('/api/requests/invalid-number')
        .expect(401); // Unauthorized checked first

      expect(errRes.headers['x-request-id']).toBeDefined();
    });

    it('4. Interceptor wraps response on instrumented route with success envelope and requestId', async () => {
      // 1. Create a request first
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Lifecycle Test Request',
          description: 'Testing instrumented route response format',
          categoryId: 1,
          building: 'Engineering Block',
          room: '101',
          priority: RequestPriority.MEDIUM,
        })
        .expect(201);

      const reqId = createRes.body.data.id;

      // 2. Call instrumented route
      const res = await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.requestId).toBeDefined();
      expect(res.body.data).toBeDefined();
      expect(res.body.data.message).toBe('Lifecycle demonstration successful');
      expect(res.body.data.requestId).toBe(reqId);
      expect(res.headers['x-request-id']).toBe(res.body.requestId);
    });

    it('wraps all successful API responses, not only the instrumented route', async () => {
      const res = await request(server)
        .get('/api/health')
        .expect(200);

      expect(res.body).toEqual({
        success: true,
        data: { status: 'ok' },
        requestId: res.headers['x-request-id'],
      });
    });

    it('5. Lifecycle evidence on instrumented route: Auth failure (401), Validation failure (400), and Authorization (403)', async () => {
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Lifecycle Evidence Request',
          description: 'Request created to verify full lifecycle pipeline and authz.',
          categoryId: 1,
          building: 'Block A',
          room: '105',
          priority: RequestPriority.MEDIUM,
        })
        .expect(201);
      const reqId = cRes.body.data.id;

      // Success (200): Middleware -> AuthGuard -> RolesGuard -> Interceptor(entry) -> Pipe -> Controller -> Service -> Interceptor(response) -> ResponseFinishLog
      const okRes = await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(okRes.body.data.lifecycleStages).toEqual([
        'middleware',
        'auth_guard',
        'roles_guard',
        'interceptor_entry',
        'pipe',
        'controller',
        'service',
      ]);
      expect(getLifecycleTrace(okRes.headers['x-request-id'])).toEqual([
        'middleware',
        'auth_guard',
        'roles_guard',
        'interceptor_entry',
        'pipe',
        'controller',
        'service',
        'interceptor_response',
        'response_finish',
      ]);

      // Auth failure (401): Missing JWT token -> rejected at AuthGuard; RolesGuard, Interceptor, Pipe, Controller, Service skipped
      const authErr = await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .expect(401);
      expect(authErr.body.statusCode).toBe(401);
      expect(getLifecycleTrace(authErr.headers['x-request-id'])).toEqual([
        'middleware',
        'auth_guard_reject',
        'response_finish',
      ]);

      // Validation failure (400): Non-integer ID 'abc' -> Interceptor entry runs, Pipe rejects, Interceptor error propagates, Controller/Service skipped
      const valErr = await request(server)
        .get('/api/lifecycle/instrumented/abc')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(400);
      expect(valErr.body.statusCode).toBe(400);
      expect(valErr.body.message).toContain('Validation failed');
      expect(getLifecycleTrace(valErr.headers['x-request-id'])).toEqual([
        'middleware',
        'auth_guard',
        'roles_guard',
        'interceptor_entry',
        'pipe_reject',
        'interceptor_error',
        'response_finish',
      ]);

      // Record ownership enforcement on instrumented route (403 for other requester & unassigned tech, 200 for dispatcher)
      await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);

      await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(403);

      await request(server)
        .get(`/api/lifecycle/instrumented/${reqId}`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);
    });
  });

  // ==========================================
  // Comprehensive Acceptance Scenarios A - J (6 - 15)
  // ==========================================
  describe('Comprehensive Assignment Acceptance Scenarios', () => {
    it('6. Scenario A: Complete normal request lifecycle OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED + feedback', async () => {
      // 1. Requester creates request (OPEN)
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'AC temperature sensor fault',
          description: 'Unit displays error code E4 and blows warm air',
          categoryId: 1,
          building: 'Block A',
          room: '204',
          priority: RequestPriority.HIGH,
        })
        .expect(201);
      const reqId = cRes.body.data.id;
      expect(cRes.body.data.status).toBe(RequestStatus.OPEN);

      // 2. Dispatcher assigns Tech 1 (ASSIGNED)
      const aRes = await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);
      expect(aRes.body.data.status).toBe(RequestStatus.ASSIGNED);

      // 3. Tech 1 starts (IN_PROGRESS)
      const sRes = await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      expect(sRes.body.data.status).toBe(RequestStatus.IN_PROGRESS);

      // 4. Tech 1 resolves (RESOLVED)
      const rRes = await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Replaced thermistor sensor and verified setpoint operation.',
        })
        .expect(200);
      expect(rRes.body.data.status).toBe(RequestStatus.RESOLVED);

      // 5. Requester closes (CLOSED)
      const clRes = await request(server)
        .post(`/api/requests/${reqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(clRes.body.data.status).toBe(RequestStatus.CLOSED);

      // 6. Requester submits feedback
      const fbRes = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5, comment: 'Repaired quickly and thoroughly!' })
        .expect(201);
      expect(fbRes.body.data.rating).toBe(5);
      expect(fbRes.body.data.technicianId).toBe(3);

      // 7. Verify status history has all 5 sequential transitions
      const hist = await request(server)
        .get(`/api/requests/${reqId}/history`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(hist.body.data).toHaveLength(5);
    });

    it('7. Scenario B: Reopen RESOLVED request, reassign to second technician, and verify feedback attribution', async () => {
      // 1. Create request (Electrical: Category 1)
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Power strip outlet burnt',
          description: 'Wall outlet sparked and needs replacement breaker',
          categoryId: 1,
          building: 'Block B',
          room: '102',
          priority: RequestPriority.MEDIUM,
        })
        .expect(201);
      const reqId = cRes.body.data.id;

      // 2. Dispatcher assigns Tech 1 (id: 3); Tech 1 starts and resolves
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Checked outlet wiring and reset circuit breaker.',
        })
        .expect(200);

      // 3. Requester reopens RESOLVED request -> clears assignment and returns to OPEN
      const reopenRes = await request(server)
        .post(`/api/requests/${reqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ reason: 'Outlet still trips under normal load' })
        .expect(200);
      expect(reopenRes.body.data.status).toBe(RequestStatus.OPEN);
      expect(reopenRes.body.data.assignedTechnicianId).toBeNull();

      // 4. Dispatcher reassigns to Tech 3 (id: 5, also supports Category 1)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 5 })
        .expect(200);

      // 5. Tech 3 starts, resolves; Requester closes; Requester rates 5 stars
      await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech3Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech3Token}`)
        .send({
          resolutionNote: 'Installed new commercial wall outlet and validated ground impedance.',
        })
        .expect(200);

      await request(server)
        .post(`/api/requests/${reqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const fb = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5 })
        .expect(201);

      // Feedback must be attributed strictly to Tech 3 (id: 5)
      expect(fb.body.data.technicianId).toBe(5);

      // Verify Tech 1 has 0 feedback
      const t1Dash = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      expect(t1Dash.body.data.feedbackCount).toBe(0);
      expect(t1Dash.body.data.averageRating).toBeNull();

      // Verify Tech 3 has 1 feedback with rating 5.0
      const t3Dash = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech3Token}`)
        .expect(200);
      expect(t3Dash.body.data.feedbackCount).toBe(1);
      expect(t3Dash.body.data.averageRating).toBe(5);
    });

    it('8. Scenario C: Unauthorized access attempts strictly rejected (403)', async () => {
      // 1. Create request by Requester 1
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Private user request',
          description: 'Testing cross-user access restrictions',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });
      const reqId = cRes.body.data.id;

      // Requester 2 cannot view, edit, cancel, or close Requester 1 request
      await request(server)
        .get(`/api/requests/${reqId}`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);

      await request(server)
        .patch(`/api/requests/${reqId}`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .send({ title: 'Malicious title change' })
        .expect(403);

      await request(server)
        .post(`/api/requests/${reqId}/cancel`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);

      // Requester cannot create category
      await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ name: 'Hacking Category', description: 'Testing invalid role' })
        .expect(403);

      // Requester cannot assign technician
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ technicianId: 3 })
        .expect(403);
    });

    it('9. Scenario D: Technician capacity limit (max 3 active jobs) enforced', async () => {
      // Assign 3 active requests to Tech 1 (id: 3)
      for (let i = 1; i <= 3; i++) {
        const cRes = await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Capacity test request ${i}`,
            description: `Testing capacity limit slot ${i} for technician`,
            categoryId: 1,
            building: 'Block A',
            room: `${i}`,
            priority: RequestPriority.LOW,
          });

        await request(server)
          .post(`/api/requests/${cRes.body.data.id}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 })
          .expect(200);
      }

      // 4th assignment to Tech 1 must be rejected with 409 Conflict
      const c4 = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Capacity test request 4',
          description: 'Testing 4th assignment attempt rejection',
          categoryId: 1,
          building: 'Block A',
          room: '4',
          priority: RequestPriority.LOW,
        });

      await request(server)
        .post(`/api/requests/${c4.body.data.id}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(409);
    });

    it('10. Scenario E: Requester active-request limit (max 5 active requests) enforced', async () => {
      // Requester 1 submits 5 active requests
      for (let i = 1; i <= 5; i++) {
        await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Requester active request ${i}`,
            description: `Testing active limit slot ${i} for requester`,
            categoryId: 1,
            building: 'Block A',
            room: `${i}`,
            priority: RequestPriority.LOW,
          })
          .expect(201);
      }

      // 6th active request attempt must be rejected with 409 Conflict
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: '6th active request attempt',
          description: 'This should be rejected under the 5-active limit rule',
          categoryId: 1,
          building: 'Block A',
          room: '6',
          priority: RequestPriority.LOW,
        })
        .expect(409);
    });

    it('11. Scenario F: Prohibited status transitions rejected (409)', async () => {
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Transition Test',
          description: 'Testing forbidden lifecycle state transitions',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });
      const reqId = cRes.body.data.id;

      // Cannot close OPEN request
      await request(server)
        .post(`/api/requests/${reqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(409);

      // Cannot reopen OPEN request
      await request(server)
        .post(`/api/requests/${reqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ reason: 'Reopening an open request makes no sense' })
        .expect(409);

      // Cancel request
      await request(server)
        .post(`/api/requests/${reqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // Cannot assign CANCELLED request
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(409);
    });

    it('12. Scenario G: Feedback validation and ratings rounding to 2 decimal places', async () => {
      // Create and close 3 requests with ratings 4, 4, 5 (average = 4.3333... -> 4.33)
      for (const r of [4, 4, 5]) {
        const cRes = await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Feedback rating test ${r}`,
            description: 'Testing mathematical rounding of technician average',
            categoryId: 1,
            building: 'Block A',
            room: '1',
            priority: RequestPriority.LOW,
          });
        const reqId = cRes.body.data.id;

        await request(server)
          .post(`/api/requests/${reqId}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 });

        await request(server)
          .post(`/api/requests/${reqId}/start`)
          .set('Authorization', `Bearer ${tech1Token}`);

        await request(server)
          .post(`/api/requests/${reqId}/resolve`)
          .set('Authorization', `Bearer ${tech1Token}`)
          .send({ resolutionNote: 'Completed repair work in full compliance.' });

        await request(server)
          .post(`/api/requests/${reqId}/close`)
          .set('Authorization', `Bearer ${requester1Token}`);

        await request(server)
          .post(`/api/requests/${reqId}/feedback`)
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({ rating: r });
      }

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      const tech1 = res.body.data.technicians.find((t: any) => t.id === 3);
      expect(tech1.feedbackCount).toBe(3);
      expect(tech1.averageRating).toBe(4.33); // Perfectly rounded to 2 decimal places
    });

    it('13. Scenario H: Dashboard accuracy and isolation across all roles', async () => {
      const uRes = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(uRes.body.data.open).toBeDefined();

      const tRes = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      expect(tRes.body.data.technicianId).toBe(3);

      const dRes = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);
      expect(dRes.body.data.totalRequests).toBeDefined();
    });

    it('14. Scenario I: Concurrent competing assignments near limit serialize cleanly', async () => {
      // Create request
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Race Condition Request',
          description: 'Testing serialized atomic mutex during assignment',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });
      const reqId = cRes.body.data.id;

      // Two competing assign requests at the same time
      const [res1, res2] = await Promise.all([
        request(server)
          .post(`/api/requests/${reqId}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 }),
        request(server)
          .post(`/api/requests/${reqId}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 }),
      ]);

      const statuses = [res1.status, res2.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(409); // Second assignment rejected because already ASSIGNED
    });

    it('15. Scenario J: Transaction rollback on failure leaves storage clean', async () => {
      const cRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Rollback verification',
          description: 'Testing transaction rollback upon validation conflict',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });
      const reqId = cRes.body.data.id;

      // Assign to Tech 1
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      // Attempt invalid transition: tech attempts resolve without starting work -> 409
      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'This should fail and roll back transaction immediately.',
        })
        .expect(409);

      // Verify request is still ASSIGNED with exactly 2 history records
      const checkRes = await request(server)
        .get(`/api/requests/${reqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(checkRes.body.data.status).toBe(RequestStatus.ASSIGNED);
      expect(checkRes.body.data.history).toHaveLength(2);
    });

    it('16. Strict null-value rejection across update, query, category, and feedback DTOs (400, never 500)', async () => {
      // Request update DTO null fields
      for (const field of ['title', 'description', 'building', 'room', 'priority', 'categoryId']) {
        await request(server)
          .patch('/api/requests/1')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({ [field]: null })
          .expect(400);
      }

      // Category create/update DTO null fields
      await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({
          name: 'Valid Category Name',
          description: 'Valid category description text',
          isActive: null,
        })
        .expect(400);

      for (const field of ['name', 'description', 'isActive']) {
        await request(server)
          .patch('/api/categories/1')
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ [field]: null })
          .expect(400);
      }

      // Feedback comment null rejection (seeded request 5 is CLOSED)
      await request(server)
        .post('/api/requests/5/feedback')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5, comment: null })
        .expect(400);

      // Action DTO null fields
      await request(server)
        .post('/api/requests/1/assign')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: null })
        .expect(400);

      await request(server)
        .post('/api/requests/3/resolve')
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ resolutionNote: null })
        .expect(400);

      await request(server)
        .post('/api/requests/4/reopen')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ reason: null })
        .expect(400);
    });

    it('17. Strict numeric validation rejects booleans, hex, scientific notation, arrays, and blank strings (400)', async () => {
      // Body numeric IDs reject boolean, hex string, array
      for (const badId of [true, '0x1', '1e1', [1], 1.5, '']) {
        await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: 'Valid numeric check title',
            description: 'Valid description with at least twenty characters.',
            categoryId: badId,
            building: 'Block A',
            room: '101',
            priority: RequestPriority.LOW,
          })
          .expect(400);

        await request(server)
          .post('/api/requests/1/assign')
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: badId })
          .expect(400);
      }

      // Query numeric pagination/filter params reject hex, scientific notation, blank, float
      for (const badQuery of [
        '?page=0x1',
        '?page=1e1',
        '?page=',
        '?limit=1.5',
        '?categoryId=0x1',
        '?categoryId=true',
      ]) {
        await request(server)
          .get(`/api/requests${badQuery}`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .expect(400);
      }
    });
  });
});
