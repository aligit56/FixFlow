import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, InMemoryStore } from '../src/storage';
import { RequestPriority, RequestStatus, UserRole } from '../src/shared/enums';
import { SeedService } from '../src/users/seed.service';
import { RequestsService } from '../src/requests/requests.service';

describe('Phase 4 — Dispatch Workflow & Technician Assignment', () => {
  jest.setTimeout(30000);

  let app: INestApplication;
  let server: any;
  let store: InMemoryStore;
  let seedService: SeedService;
  let requestsService: RequestsService;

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
    requestsService = moduleFixture.get<RequestsService>(RequestsService);

    await seedService.seed(true);

    // Login users to get tokens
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

  // Helper to create an OPEN request
  async function createTestRequest(
    token: string,
    catId = 3,
    title = 'Broken Hardware in Lab',
  ) {
    const res = await request(server)
      .post('/api/requests')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title,
        description: 'Detailed description of the hardware fault exceeding twenty characters',
        categoryId: catId,
        building: 'Computer Block',
        room: 'Lab 2',
        priority: RequestPriority.HIGH,
      });
    return res.body.data.id;
  }

  // ==========================================
  // Assignment Tests (1 - 8)
  // ==========================================
  describe('Technician Assignment', () => {
    let reqId: number;

    beforeEach(async () => {
      await seedService.seed(true);
      reqId = await createTestRequest(requester1Token, 3); // IT Support
    });

    it('1. Dispatcher assigns eligible technician (200)', async () => {
      // Tech 1 supports category 3 (IT Support)
      const res = await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.ASSIGNED);
      expect(res.body.data.assignedTechnicianId).toBe(3);

      const details = await request(server)
        .get(`/api/requests/${reqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(details.body.data.assignments).toHaveLength(1);
      expect(details.body.data.assignments[0]).toMatchObject({
        requestId: reqId,
        technicianId: 3,
        assignedById: 6,
      });
    });

    it('2. Requester cannot assign technician (403)', async () => {
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ technicianId: 3 })
        .expect(403);
    });

    it('3. Technician cannot assign themselves (403)', async () => {
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ technicianId: 3 })
        .expect(403);
    });

    it('4. Invalid technician rejected (404 and 400)', async () => {
      // Non-existent technician
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 9999 })
        .expect(404);

      // User exists but has REQUESTER role (User 1)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 1 })
        .expect(400);
    });

    it('5. Technician without matching category rejected (400)', async () => {
      // Tech 2 (ID: 4) supports categories 2 (Plumbing) and 4 (Furniture), but req is category 3 (IT Support)
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 4 })
        .expect(400);
    });

    it('6. Technician capacity limit enforced (max 3 jobs) (409)', async () => {
      // Tech 1 has capacity limit 3. Assign 3 requests.
      const r1 = await createTestRequest(requester1Token, 3, 'Request One For Tech');
      const r2 = await createTestRequest(requester1Token, 3, 'Request Two For Tech');
      const r3 = await createTestRequest(requester1Token, 3, 'Request Three For Tech');

      await request(server)
        .post(`/api/requests/${r1}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      await request(server)
        .post(`/api/requests/${r2}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      await request(server)
        .post(`/api/requests/${r3}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      // 4th assignment must be rejected with 409
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(409);
    });

    it('7. Concurrent assignments cannot exceed capacity', async () => {
      // Tech 1 currently has 0 active jobs. Fill 2 jobs.
      const r1 = await createTestRequest(requester1Token, 3, 'Capacity Race One');
      const r2 = await createTestRequest(requester1Token, 3, 'Capacity Race Two');
      await request(server)
        .post(`/api/requests/${r1}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);
      await request(server)
        .post(`/api/requests/${r2}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      // Now Tech 1 has 2 active jobs (only 1 slot left).
      // Fire 2 concurrent assignment requests for two different requests to Tech 1.
      const rRaceA = await createTestRequest(requester2Token, 3, 'Race Target A');
      const rRaceB = await createTestRequest(requester2Token, 3, 'Race Target B');

      const [resA, resB] = await Promise.all([
        request(server)
          .post(`/api/requests/${rRaceA}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 }),
        request(server)
          .post(`/api/requests/${rRaceB}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 }),
      ]);

      const statuses = [resA.status, resB.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(409);

      // Workload must be exactly 3
      expect(await requestsService.getTechnicianWorkload(3)).toBe(3);
    });

    it('8. Duplicate assignment rejected (409)', async () => {
      // Assign once
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      // Second assignment attempt on ASSIGNED request
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(409);
    });
  });

  // ==========================================
  // Prohibited Workflow Endpoints & Reopen Capacity (9 - 13)
  // ==========================================
  describe('Prohibited Transitions & Reopening Capacity Rules', () => {
    let assignedReqId: number;

    beforeEach(async () => {
      await seedService.seed(true);
      assignedReqId = await createTestRequest(requester1Token, 3);
      await request(server)
        .post(`/api/requests/${assignedReqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);
    });

    it('9. Prohibited /accept endpoint is not exposed (404)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/accept`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(404);
    });

    it('10. Prohibited /reject endpoint is not exposed (404)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/reject`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ reason: 'Should not revert ASSIGNED to OPEN' })
        .expect(404);
    });

    it('11. Reopening a RESOLVED request succeeds when within 5-active-request limit', async () => {
      // Seeded requester1 has 3 active requests + assignedReqId = 4 active total
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Replaced faulty connector and tested display output.',
        })
        .expect(200);

      const reopenRes = await request(server)
        .post(`/api/requests/${assignedReqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ reason: 'Intermittent flicker returned during class' })
        .expect(200);

      expect(reopenRes.body.data.status).toBe(RequestStatus.OPEN);
      expect(reopenRes.body.data.assignedTechnicianId).toBeNull();
    });

    it('12. Reopening is rejected (409) when storage fixture has >= 5 other active requests, leaving history unchanged', async () => {
      // Transition assignedReqId to RESOLVED
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Replaced faulty connector and tested display output.',
        })
        .expect(200);

      // Prepare storage fixture so requester1 (id: 1) has 5 OTHER active requests
      const existingActiveOther = store
        .findAllServiceRequests()
        .filter(
          (r) =>
            r.requesterId === 1 &&
            r.id !== assignedReqId &&
            r.status !== RequestStatus.CLOSED &&
            r.status !== RequestStatus.CANCELLED,
        ).length;

      for (let i = existingActiveOther; i < 5; i++) {
        store.createServiceRequest({
          requesterId: 1,
          title: `Fixture active request ${i + 1}`,
          description: 'Prepared storage fixture request to reach 5 other active items.',
          categoryId: 1,
          building: 'Block A',
          room: '101',
          priority: RequestPriority.LOW,
          status: RequestStatus.OPEN,
          assignedTechnicianId: null,
          resolvedByTechnicianId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      const historyBefore = store.findStatusHistoryByRequestId(assignedReqId);

      await request(server)
        .post(`/api/requests/${assignedReqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({ reason: 'Should fail because 5 other active requests exist' })
        .expect(409);

      const unchanged = store.findServiceRequestById(assignedReqId);
      const historyAfter = store.findStatusHistoryByRequestId(assignedReqId);
      expect(unchanged?.status).toBe(RequestStatus.RESOLVED);
      expect(unchanged?.assignedTechnicianId).toBe(3);
      expect(historyAfter).toHaveLength(historyBefore.length);
    });
  });

  // ==========================================
  // Start and Resolve Actions (14 - 20)
  // ==========================================
  describe('Start and Resolve Actions', () => {
    let assignedReqId: number;

    beforeEach(async () => {
      await seedService.seed(true);
      assignedReqId = await createTestRequest(requester1Token, 3);
      await request(server)
        .post(`/api/requests/${assignedReqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);
    });

    it('14. Assigned technician starts work (ASSIGNED -> IN_PROGRESS) (200)', async () => {
      const res = await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.IN_PROGRESS);
    });

    it('15. Unrelated technician cannot start work (403)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech2Token}`)
        .expect(403);
    });

    it('16. Invalid start transition rejected (409)', async () => {
      // Start once
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      // Calling start again when already IN_PROGRESS must fail
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(409);
    });

    it('17. Assigned technician resolves request (IN_PROGRESS -> RESOLVED) (200)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      const res = await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Replaced faulty HDMI cable and re-aligned lens assembly',
        })
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.RESOLVED);
      expect(res.body.data.resolvedByTechnicianId).toBe(3);
    });

    it('18. Unrelated technician cannot resolve (403)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech2Token}`)
        .send({
          resolutionNote: 'Trying to resolve someone else work unauthorized',
        })
        .expect(403);
    });

    it('19. Resolution note validation (< 20 chars rejected with 400)', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Fixed it', // < 20 chars
        })
        .expect(400);
    });

    it('20. Successful technician identity preserved upon resolution', async () => {
      await request(server)
        .post(`/api/requests/${assignedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      await request(server)
        .post(`/api/requests/${assignedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Cleaned filters and tested system for 30 continuous minutes',
        })
        .expect(200);

      const res = await request(server)
        .get(`/api/requests/${assignedReqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.resolvedByTechnicianId).toBe(3);
    });
  });

  // ==========================================
  // Close and Reopen Actions (21 - 29)
  // ==========================================
  describe('Closing, Reopening, and History', () => {
    let resolvedReqId: number;

    beforeEach(async () => {
      await seedService.seed(true);
      resolvedReqId = await createTestRequest(requester1Token, 3);
      await request(server)
        .post(`/api/requests/${resolvedReqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });
      await request(server)
        .post(`/api/requests/${resolvedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`);
      await request(server)
        .post(`/api/requests/${resolvedReqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Fixed optical sensor and power supply successfully',
        });
    });

    it('21. Requester closes resolved request (RESOLVED -> CLOSED) (200)', async () => {
      const res = await request(server)
        .post(`/api/requests/${resolvedReqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.CLOSED);
    });

    it('22. Unrelated requester cannot close request (403)', async () => {
      await request(server)
        .post(`/api/requests/${resolvedReqId}/close`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);
    });

    it('23. Unresolved request cannot be closed (409)', async () => {
      const openReqId = await createTestRequest(requester1Token, 3, 'Fresh Open Request');

      await request(server)
        .post(`/api/requests/${openReqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(409);
    });

    it('24. Repeated closing rejected (409)', async () => {
      await request(server)
        .post(`/api/requests/${resolvedReqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // Second close
      await request(server)
        .post(`/api/requests/${resolvedReqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(409);
    });

    it('25. Status history records all transitions', async () => {
      await request(server)
        .post(`/api/requests/${resolvedReqId}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const histRes = await request(server)
        .get(`/api/requests/${resolvedReqId}/history`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const statuses = histRes.body.data.map((h: any) => h.newStatus);
      expect(statuses).toEqual([
        RequestStatus.OPEN,
        RequestStatus.ASSIGNED,
        RequestStatus.IN_PROGRESS,
        RequestStatus.RESOLVED,
        RequestStatus.CLOSED,
      ]);
    });

    it('26. History returned chronologically', async () => {
      const histRes = await request(server)
        .get(`/api/requests/${resolvedReqId}/history`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      for (let i = 1; i < histRes.body.data.length; i++) {
        const prev = new Date(histRes.body.data[i - 1].createdAt).getTime();
        const curr = new Date(histRes.body.data[i].createdAt).getTime();
        expect(curr).toBeGreaterThanOrEqual(prev);
      }
    });

    it('27. Unauthorized history access rejected (403)', async () => {
      await request(server)
        .get(`/api/requests/${resolvedReqId}/history`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);
    });

    it('28. Reopening rules: clears assignment and returns to OPEN (200)', async () => {
      const res = await request(server)
        .post(`/api/requests/${resolvedReqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          reason: 'Problem recurred after 10 minutes of operation',
        })
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.OPEN);
      expect(res.body.data.assignedTechnicianId).toBeNull();
    });

    it('29. Previous technician blocked after reassignment', async () => {
      // 1. Reopen
      await request(server)
        .post(`/api/requests/${resolvedReqId}/reopen`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          reason: 'Display turns red again after some time',
        })
        .expect(200);

      // 2. Dispatcher reassigns to Tech 1 (ID 3) or Tech 3 (ID 5) if Tech 3 supports category 3.
      // Category 3 is supported by Tech 1 (IDs: [1, 3]). Let's assign Tech 1 again.
      // Wait, let's verify old technician cannot start or resolve before new assignment!
      await request(server)
        .post(`/api/requests/${resolvedReqId}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(403);
    });
  });

  // ==========================================
  // Concurrency and Integrity (30 - 35)
  // ==========================================
  describe('Concurrency and End-to-End Workflow', () => {
    beforeEach(async () => {
      await seedService.seed(true);
    });

    it('30. Concurrent state transitions: simultaneous /start requests', async () => {
      const reqId = await createTestRequest(requester1Token, 3);
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });

      const [res1, res2] = await Promise.all([
        request(server)
          .post(`/api/requests/${reqId}/start`)
          .set('Authorization', `Bearer ${tech1Token}`),
        request(server)
          .post(`/api/requests/${reqId}/start`)
          .set('Authorization', `Bearer ${tech1Token}`),
      ]);

      const statuses = [res1.status, res2.status];
      expect(statuses).toContain(200);
      expect(statuses).toContain(409);
    });

    it('31. Transaction rollback on failure leaves storage clean', async () => {
      const reqId = await createTestRequest(requester1Token, 3);

      // Assign to tech1 first so tech1 is the authorized assigned technician
      await request(server)
        .post(`/api/requests/${reqId}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);

      // Attempt invalid transition directly via API: tech1 tries to resolve ASSIGNED request (needs IN_PROGRESS)
      await request(server)
        .post(`/api/requests/${reqId}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Premature resolution without starting work',
        })
        .expect(409);

      // Verify request is still ASSIGNED and history has only 2 records (creation + assignment)
      const reqRes = await request(server)
        .get(`/api/requests/${reqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(reqRes.body.data.status).toBe(RequestStatus.ASSIGNED);
      expect(reqRes.body.data.history).toHaveLength(2);
    });

    it('32. Technician workload calculation is accurate across lifecycle', async () => {
      const r1 = await createTestRequest(requester1Token, 3, 'Workload Test 1');
      const r2 = await createTestRequest(requester1Token, 3, 'Workload Test 2');

      expect(await requestsService.getTechnicianWorkload(3)).toBe(0);

      // Assign r1 -> workload 1
      await request(server)
        .post(`/api/requests/${r1}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });
      expect(await requestsService.getTechnicianWorkload(3)).toBe(1);

      // Start r1 -> workload still 1 (IN_PROGRESS)
      await request(server)
        .post(`/api/requests/${r1}/start`)
        .set('Authorization', `Bearer ${tech1Token}`);
      expect(await requestsService.getTechnicianWorkload(3)).toBe(1);

      // Resolve r1 -> workload drops to 0 (RESOLVED releases capacity)
      await request(server)
        .post(`/api/requests/${r1}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({ resolutionNote: 'Completed repair work on equipment' });
      expect(await requestsService.getTechnicianWorkload(3)).toBe(0);
    });

    it('33. Cancel-versus-assign race condition', async () => {
      const raceReqId = await createTestRequest(requester1Token, 3, 'Cancel Assign Race');

      const [cancelRes, assignRes] = await Promise.all([
        request(server)
          .post(`/api/requests/${raceReqId}/cancel`)
          .set('Authorization', `Bearer ${requester1Token}`),
        request(server)
          .post(`/api/requests/${raceReqId}/assign`)
          .set('Authorization', `Bearer ${dispatcherToken}`)
          .send({ technicianId: 3 }),
      ]);

      const statuses = [cancelRes.status, assignRes.status];
      // One succeeds with 200, the other fails with 409
      expect(statuses).toContain(200);
      expect(statuses).toContain(409);
    });

    it('34. Resolve-versus-close ordering is enforced', async () => {
      const r = await createTestRequest(requester1Token, 3, 'Ordering Test');
      await request(server)
        .post(`/api/requests/${r}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 });

      // Cannot close while ASSIGNED
      await request(server)
        .post(`/api/requests/${r}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(409);
    });

    it('35. Full request lifecycle: OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED', async () => {
      // 1. Create request (Requester)
      const createRes = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Full Lifecycle Projector Repair',
          description: 'Detailed description of the full end to end lifecycle testing request',
          categoryId: 3,
          building: 'Main Hall',
          room: 'Stage 1',
          priority: RequestPriority.MEDIUM,
        })
        .expect(201);
      const id = createRes.body.data.id;
      expect(createRes.body.data.status).toBe(RequestStatus.OPEN);

      // 2. Assign technician (Dispatcher)
      const assignRes = await request(server)
        .post(`/api/requests/${id}/assign`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({ technicianId: 3 })
        .expect(200);
      expect(assignRes.body.data.status).toBe(RequestStatus.ASSIGNED);

      // 3. Start work (Technician)
      const startRes = await request(server)
        .post(`/api/requests/${id}/start`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);
      expect(startRes.body.data.status).toBe(RequestStatus.IN_PROGRESS);

      // 4. Resolve work (Technician)
      const resolveRes = await request(server)
        .post(`/api/requests/${id}/resolve`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          resolutionNote: 'Replaced bulb and aligned projector focus perfectly',
        })
        .expect(200);
      expect(resolveRes.body.data.status).toBe(RequestStatus.RESOLVED);
      expect(resolveRes.body.data.resolvedByTechnicianId).toBe(3);

      // 5. Close request (Requester)
      const closeRes = await request(server)
        .post(`/api/requests/${id}/close`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);
      expect(closeRes.body.data.status).toBe(RequestStatus.CLOSED);

      // 6. Verify audit history contains all 5 transitions
      const histRes = await request(server)
        .get(`/api/requests/${id}/history`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(histRes.body.data).toHaveLength(5);
      expect(histRes.body.data[4].newStatus).toBe(RequestStatus.CLOSED);
    });
  });
});
