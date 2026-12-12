// ============================================
// Phase 5 Test Suite: Feedback, Ratings, Dashboards & Metrics
// ============================================

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, InMemoryStore } from '../src/storage';
import { RequestPriority, RequestStatus, UserRole } from '../src/shared/enums';
import { SeedService } from '../src/users/seed.service';

describe('Phase 5 — Feedback, Ratings, Dashboards & Metrics', () => {
  jest.setTimeout(30000);

  let app: INestApplication;
  let server: any;
  let store: InMemoryStore;
  let seedService: SeedService;

  let dispatcherToken: string;
  let requester1Token: string;
  let requester2Token: string;
  let tech1Token: string;
  let tech2Token: string;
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
    store = moduleFixture.get<InMemoryStore>(FIXFLOW_STORE);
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

    const t2Log = await request(server).post('/api/auth/login').send({
      email: 'tech2@fixflow.com',
      password: 'Password123',
    });
    tech2Token = t2Log.body.data.accessToken;

    const t3Log = await request(server).post('/api/auth/login').send({
      email: 'tech3@fixflow.com',
      password: 'Password123',
    });
    tech3Token = t3Log.body.data.accessToken;
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  // Helper to complete a request all the way to CLOSED
  async function createClosedRequest(
    reqToken = requester1Token,
    tToken = tech1Token,
    techId = 3,
    catId = 1,
  ): Promise<number> {
    const createRes = await request(server)
      .post('/api/requests')
      .set('Authorization', `Bearer ${reqToken}`)
      .send({
        title: 'Feedback Test Request',
        description: 'Detailed description for testing feedback workflow',
        categoryId: catId,
        building: 'Block C',
        room: '101',
        priority: RequestPriority.HIGH,
      })
      .expect(201);

    const reqId = createRes.body.data.id;

    await request(server)
      .post(`/api/requests/${reqId}/assign`)
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: techId })
      .expect(200);

    await request(server)
      .post(`/api/requests/${reqId}/start`)
      .set('Authorization', `Bearer ${tToken}`)
      .expect(200);

    await request(server)
      .post(`/api/requests/${reqId}/resolve`)
      .set('Authorization', `Bearer ${tToken}`)
      .send({
        resolutionNote: 'Successfully completed repair with replacement part.',
      })
      .expect(200);

    await request(server)
      .post(`/api/requests/${reqId}/close`)
      .set('Authorization', `Bearer ${reqToken}`)
      .expect(200);

    return reqId;
  }

  // ==========================================
  // Feedback Submission & Validation (1 - 15)
  // ==========================================
  describe('Feedback Submission & Permissions', () => {
    beforeEach(async () => {
      await seedService.seed(true);
    });

    it('1. Valid feedback submission on CLOSED request (201)', async () => {
      const reqId = await createClosedRequest();

      const res = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          rating: 5,
          comment: 'Excellent, prompt repair!',
        })
        .expect(201);

      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.requestId).toBe(reqId);
      expect(res.body.data.rating).toBe(5);
      expect(res.body.data.comment).toBe('Excellent, prompt repair!');
      expect(res.body.data.technicianId).toBe(3); // Tech 1
    });

    it('2. Feedback by unrelated requester rejected (403)', async () => {
      const reqId = await createClosedRequest(); // Owned by requester 1

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester2Token}`) // Requester 2
        .send({ rating: 4 })
        .expect(403);
    });

    it('3. Feedback by technician rejected (403)', async () => {
      const reqId = await createClosedRequest();

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ rating: 5 })
        .expect(403);
    });

    it('4. Feedback by dispatcher rejected (403)', async () => {
      const reqId = await createClosedRequest();

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ rating: 5 })
        .expect(403);
    });

    it('5. Feedback on OPEN request rejected (409)', async () => {
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Open Request',
          description: 'Testing feedback rejection on open request',
          categoryId: 1,
          building: 'Block A',
          room: '10',
          priority: RequestPriority.LOW,
        });

      await request(server)
        .post(`/api/requests/${createRes.body.data.id}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5 })
        .expect(409);
    });

    it('6. Feedback on RESOLVED request rejected (409)', async () => {
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Resolved Request',
          description: 'Testing feedback rejection on resolved request',
          categoryId: 1,
          building: 'Block A',
          room: '10',
          priority: RequestPriority.LOW,
        });
      const reqId = createRes.body.data.id;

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
        .send({
          resolutionNote: 'Fixed issues properly and cleaned up the workspace.',
        });

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4 })
        .expect(409);
    });

    it('7. Feedback on CLOSED request accepted (201)', async () => {
      const reqId = await createClosedRequest();

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4 })
        .expect(201);
    });

    it('8. Feedback on CANCELLED request rejected (409)', async () => {
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Cancel Request',
          description: 'Testing feedback rejection on cancelled request',
          categoryId: 1,
          building: 'Block A',
          room: '10',
          priority: RequestPriority.LOW,
        });
      const reqId = createRes.body.data.id;

      await request(server)
        .post(`/api/requests/${reqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 1 })
        .expect(409);
    });

    it('9. Duplicate feedback rejected (409)', async () => {
      const reqId = await createClosedRequest();

      // First submission succeeds
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5 })
        .expect(201);

      // Second submission rejected with 409
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4 })
        .expect(409);
    });

    it('10. Concurrent duplicate feedback attempts (one 201, one 409)', async () => {
      const reqId = await createClosedRequest();

      const [res1, res2] = await Promise.all([
        request(server)
          .post(`/api/requests/${reqId}/feedback`)
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({ rating: 5, comment: 'Submission A' }),
        request(server)
          .post(`/api/requests/${reqId}/feedback`)
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({ rating: 4, comment: 'Submission B' }),
      ]);

      const statuses = [res1.status, res2.status];
      expect(statuses).toContain(201);
      expect(statuses).toContain(409);

      // Verify only one feedback is stored in total
      const fbList = store.findAllFeedback().filter((f) => f.requestId === reqId);
      expect(fbList).toHaveLength(1);
    });

    it('11. Invalid ratings rejected (400)', async () => {
      const reqId = await createClosedRequest();

      // Rating < 1
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 0 })
        .expect(400);

      // Rating > 5
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 6 })
        .expect(400);

      // Non-integer rating
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4.5 })
        .expect(400);

      // String rating
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 'five' })
        .expect(400);
    });

    it('12. Invalid comment rejected (400)', async () => {
      const reqId = await createClosedRequest();

      // Comment exceeding 500 characters
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          rating: 4,
          comment: 'a'.repeat(501),
        })
        .expect(400);
    });

    it('13. Spoofed fields rejected (400)', async () => {
      const reqId = await createClosedRequest();

      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          rating: 5,
          technicianId: 999, // Should be rejected by forbidNonWhitelisted
        })
        .expect(400);
    });

    it('14. Feedback assigned to successful technician', async () => {
      const reqId = await createClosedRequest(requester1Token, tech1Token, 3, 1);

      const res = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5 })
        .expect(201);

      expect(res.body.data.technicianId).toBe(3);
    });

    it('15. Reassignment does not misattribute feedback (attributed to final successful tech)', async () => {
      // 1. Create request in category 1 (supported by tech1 [1, 3] and tech3 [1, 2])
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Reassignment attribution test',
          description: 'Testing attribution after reopen and reassignment',
          categoryId: 1,
          building: 'Block B',
          room: '202',
          priority: RequestPriority.MEDIUM,
        });
      const reqId = createRes.body.data.id;

      // 2. Assign to Tech 1 (id: 3)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });

      // 3. Tech 1 starts and resolves
      await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`);

      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'First attempt at repair by technician one.',
        });

      // 4. Requester reopens request (issue was not fully fixed)
      await request(server)
        .post(`/api/requests/${reqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          reason: 'Unit started failing again shortly after departure.',
        })
        .expect(200);

      // 5. Dispatcher reassigns to Tech 3 (id: 5, who also supports category 1)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 5 })
        .expect(200);

      // 6. Tech 3 starts and resolves
      await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech3Token}`);

      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech3Token}`)
        .send({
          resolutionNote: 'Completely replaced burnt fuse assembly and tested.',
        });

      // 7. Requester closes request
      await request(server)
        .post(`/api/requests/${reqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // 8. Requester submits feedback
      const fbRes = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          rating: 5,
          comment: 'Tech 3 solved what Tech 1 could not!',
        })
        .expect(201);

      // Feedback must be attributed strictly to Tech 3 (id: 5), not Tech 1!
      expect(fbRes.body.data.technicianId).toBe(5);
    });
  });

  // ==========================================
  // Feedback Retrieval (16 - 18)
  // ==========================================
  describe('Feedback Retrieval Endpoint', () => {
    let reqId: number;

    beforeEach(async () => {
      await seedService.seed(true);
      reqId = await createClosedRequest();
      await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5, comment: 'Great service' });
    });

    it('16. Owner requester can view feedback (200)', async () => {
      const res = await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.rating).toBe(5);
      expect(res.body.data.comment).toBe('Great service');
    });

    it('17. Dispatcher and assigned technician can view feedback (200)', async () => {
      await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
    });

    it('18. Unrelated requester or technician cannot view feedback (403)', async () => {
      await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);

      await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${tech2Token}`)
        .expect(403);
    });
  });

  // ==========================================
  // Dashboards & Metrics (19 - 35)
  // ==========================================
  describe('Role-Based Dashboards & Extended Metrics', () => {
    beforeEach(async () => {
      await seedService.seed(true);
    });

    it('19. Requester dashboard counts reflect accurate totals', async () => {
      // Requester 1 creates 2 requests: 1 OPEN, 1 CLOSED with feedback
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Req 1',
          description: 'Description 1 for test requester dashboard',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });

      const closedId = await createClosedRequest();
      await request(server)
        .post(`/api/requests/${closedId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4 });

      const res = await request(server)
        .get('/api/reports/requester')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(2);
      expect(res.body.data.open).toBe(1);
      expect(res.body.data.closed).toBe(1);
      expect(res.body.data.active).toBe(1);
      expect(res.body.data.feedbackSubmitted).toBe(1);
      expect(res.body.data.awaitingFeedback).toBe(0);
      expect(res.body.data.byStatus.OPEN).toBe(1);
      expect(res.body.data.byStatus.CLOSED).toBe(1);
    });

    it('20. Requester dashboard isolates data between users', async () => {
      await createClosedRequest(); // Owned by Requester 1

      const r2Res = await request(server)
        .get('/api/reports/requester')
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(200);

      expect(r2Res.body.data.total).toBe(0);
      expect(r2Res.body.data.active).toBe(0);
      expect(r2Res.body.data.closed).toBe(0);
    });

    it('21. Technician dashboard counts and metrics', async () => {
      // Tech 1 completes a request and gets a 5-star rating
      const closedId = await createClosedRequest(requester1Token, tech1Token, 3, 1);
      await request(server)
        .post(`/api/requests/${closedId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5 });

      const res = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      expect(res.body.data.technicianId).toBe(3);
      expect(res.body.data.closed).toBe(1);
      expect(res.body.data.totalCompleted).toBe(1);
      expect(res.body.data.feedbackCount).toBe(1);
      expect(res.body.data.averageRating).toBe(5);
      expect(res.body.data.activeWorkload).toBe(0);
      expect(res.body.data.availableCapacity).toBe(3);
    });

    it('22. Technician dashboard isolates data from other technicians', async () => {
      await createClosedRequest(requester1Token, tech1Token, 3, 1);

      const t2Res = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech2Token}`)
        .expect(200);

      expect(t2Res.body.data.technicianId).toBe(4);
      expect(t2Res.body.data.totalCompleted).toBe(0);
      expect(t2Res.body.data.feedbackCount).toBe(0);
      expect(t2Res.body.data.averageRating).toBeNull();
    });

    it('23. Technician capacity reporting updates with active workload', async () => {
      // Create request and assign to Tech 1 (status: ASSIGNED)
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Active Workload Test',
          description: 'Testing workload increment in technician dashboard',
          categoryId: 1,
          building: 'Block A',
          room: '10',
          priority: RequestPriority.MEDIUM,
        });

      await request(server)
        .post(`/api/requests/${createRes.body.data.id}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });

      const res = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      expect(res.body.data.assigned).toBe(1);
      expect(res.body.data.activeWorkload).toBe(1);
      expect(res.body.data.availableCapacity).toBe(2);
    });

    it('24. Dispatcher dashboard reports system-wide statistics', async () => {
      await createClosedRequest();

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(res.body.data.totalRequests).toBe(1);
      expect(res.body.data.byStatus.CLOSED).toBe(1);
      expect(res.body.data.totalTechnicians).toBe(3);
      expect(res.body.data.technicians).toHaveLength(3);
    });

    it('25. Dispatcher dashboard accurately counts by status', async () => {
      // 1 OPEN, 1 CLOSED
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Open One',
          description: 'Testing status counts in dispatcher dashboard',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });

      await createClosedRequest();

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(res.body.data.totalRequests).toBe(2);
      expect(res.body.data.byStatus.OPEN).toBe(1);
      expect(res.body.data.byStatus.CLOSED).toBe(1);
      expect(res.body.data.requestsAwaitingAssignment).toBe(1);
    });

    it('26. Dispatcher dashboard counts by category', async () => {
      // Category 1: HVAC, Category 2: Electrical
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'HVAC Job',
          description: 'Category breakdown test HVAC unit broken',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      const hvacCat = res.body.data.byCategory.find((c: any) => c.categoryId === 1);
      expect(hvacCat).toBeDefined();
      expect(hvacCat.total).toBe(1);
      expect(hvacCat.active).toBe(1);
    });

    it('27. Dispatcher dashboard counts by priority', async () => {
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'High priority job',
          description: 'Testing priority breakdown in dispatcher dashboard',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.HIGH,
        });

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(res.body.data.byPriority.HIGH).toBe(1);
      expect(res.body.data.byPriority.LOW).toBe(0);
    });

    it('28. Empty dataset reporting returns valid zeroes and nulls', async () => {
      // Seed with false to get clean state without demonstration requests
      await seedService.seed(false);

      const dispRes = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(dispRes.body.data.totalRequests).toBe(0);
      expect(dispRes.body.data.byStatus.OPEN).toBe(0);
      expect(dispRes.body.data.technicians[0].feedbackCount).toBe(0);
      expect(dispRes.body.data.technicians[0].averageRating).toBeNull();
    });

    it('29. Cancelled requests do not count as active workload', async () => {
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'To be cancelled',
          description: 'Testing cancelled request excluded from active metrics',
          categoryId: 1,
          building: 'Block A',
          room: '1',
          priority: RequestPriority.LOW,
        });

      await request(server)
        .post(`/api/requests/${createRes.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const rRes = await request(server)
        .get('/api/reports/requester')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(rRes.body.data.cancelled).toBe(1);
      expect(rRes.body.data.active).toBe(0);
    });

    it('30. Technician average rating calculation with multiple ratings', async () => {
      // Complete two requests for Tech 1: one rated 4, one rated 5 -> average 4.5
      const req1 = await createClosedRequest(requester1Token, tech1Token, 3, 1);
      await request(server)
        .post(`/api/requests/${req1}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 4 });

      const req2 = await createClosedRequest(requester2Token, tech1Token, 3, 1);
      await request(server)
        .post(`/api/requests/${req2}/feedback`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .send({ rating: 5 });

      const res = await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      const tech1Summary = res.body.data.technicians.find((t: any) => t.id === 3);
      expect(tech1Summary.feedbackCount).toBe(2);
      expect(tech1Summary.averageRating).toBe(4.5);
    });

    it('31. Unauthorized dashboard access rejected (403)', async () => {
      // Requester cannot access dispatcher dashboard
      await request(server)
        .get('/api/reports/dispatcher')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(403);

      // Technician cannot access requester dashboard
      await request(server)
        .get('/api/reports/requester')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(403);

      // Dispatcher cannot access technician dashboard
      await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(403);
    });

    it('32. Missing JWT token on reports rejected (401)', async () => {
      await request(server).get('/api/reports/requester').expect(401);
      await request(server).get('/api/reports/technician').expect(401);
      await request(server).get('/api/reports/dispatcher').expect(401);
      await request(server).get('/api/dashboard').expect(401);
    });

    it('33. Universal GET /api/dashboard dispatches according to user role', async () => {
      // Requester gets requester dashboard
      const rDash = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(rDash.body.data.open).toBeDefined();

      // Technician gets technician dashboard
      const tDash = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      expect(tDash.body.data.technicianId).toBe(3);

      // Dispatcher gets dispatcher dashboard
      const dDash = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);
      expect(dDash.body.data.totalTechnicians).toBeDefined();
    });

    it('34. Full request lifecycle followed by feedback submission', async () => {
      // 1. Create request
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Full Lifecycle Electrical Repair',
          description: 'Main electrical distribution panel circuit breaker tripped',
          categoryId: 1, // Electrical (supported by Tech 3 id: 5)
          building: 'Lab Block',
          room: '401',
          priority: RequestPriority.HIGH,
        })
        .expect(201);
      const reqId = createRes.body.data.id;

      // 2. Assign to Tech 3 (supports Electrical)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 5 }) // Tech 3
        .expect(200);

      // 3. Tech 3 starts work
      await request(server)
        .post(`/api/requests/${reqId}/start`)
        .set('Authorization', `Bearer ${tech3Token}`)
        .expect(200);

      // 4. Tech 3 resolves
      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech3Token}`)
        .send({
          resolutionNote: 'Replaced faulty circuit breaker and tested line voltage under full load.',
        })
        .expect(200);

      // 5. Requester closes
      await request(server)
        .post(`/api/requests/${reqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // 6. Requester submits feedback
      const fbRes = await request(server)
        .post(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          rating: 5,
          comment: 'Electrical distribution panel works flawlessly now. Thank you!',
        })
        .expect(201);

      expect(fbRes.body.data.technicianId).toBe(5);

      // 7. Requester views feedback
      const getFb = await request(server)
        .get(`/api/requests/${reqId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(getFb.body.data.rating).toBe(5);
    });

    it('35. Technician metrics reflect accurate rating and completed work after full workflow', async () => {
      const closedId = await createClosedRequest(requester1Token, tech3Token, 5, 1);
      await request(server)
        .post(`/api/requests/${closedId}/feedback`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ rating: 5, comment: 'Flawless repair work' })
        .expect(201);

      const res = await request(server)
        .get('/api/reports/technician')
        .set('Authorization', `Bearer ${tech3Token}`)
        .expect(200);

      expect(res.body.data.technicianId).toBe(5);
      expect(res.body.data.closed).toBe(1);
      expect(res.body.data.totalCompleted).toBe(1);
      expect(res.body.data.feedbackCount).toBe(1);
      expect(res.body.data.averageRating).toBe(5);
      expect(res.body.data.activeWorkload).toBe(0);
    });
  });
});
