import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, IFixFlowStore } from '../src/storage';
import { RequestPriority, RequestStatus, UserRole } from '../src/shared/enums';
import { SeedService } from '../src/users/seed.service';

describe('Phase 3 — Categories & Service Requests', () => {
  let app: INestApplication;
  let server: any;
  let store: IFixFlowStore;
  let seedService: SeedService;

  let dispatcherToken: string;
  let requester1Token: string;
  let requester2Token: string;
  let tech1Token: string;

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

    // Obtain JWT tokens for each role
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
  });

  afterAll(async () => {
    await app.close();
  });

  // ==========================================
  // Category Tests (1 - 7)
  // ==========================================
  describe('Category Management', () => {
    let createdCatId: number;

    it('1. Dispatcher creates category', async () => {
      const res = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({
          name: 'HVAC Air Conditioning',
          description: 'Heating, ventilation, and AC climate controls',
        })
        .expect(201);

      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.name).toBe('HVAC Air Conditioning');
      expect(res.body.data.isActive).toBe(true);
      createdCatId = res.body.data.id;
    });

    it('2. Requester cannot create category (403)', async () => {
      await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          name: 'Requester Cat',
          description: 'Unauthorized category creation attempt',
        })
        .expect(403);
    });

    it('3. Technician cannot create category (403)', async () => {
      await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tech1Token}`)
        .send({
          name: 'Tech Cat',
          description: 'Unauthorized category creation attempt',
        })
        .expect(403);
    });

    it('4. Duplicate category rejected (409)', async () => {
      await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({
          name: '  hvac air conditioning  ',
          description: 'Duplicate name with different casing and whitespace',
        })
        .expect(409);
    });

    it('5. Category update', async () => {
      const res = await request(server)
        .patch(`/api/categories/${createdCatId}`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .send({
          description: 'Updated ventilation and air temperature maintenance',
        })
        .expect(200);

      expect(res.body.data.description).toBe(
        'Updated ventilation and air temperature maintenance',
      );
    });

    it('6. Category soft deletion', async () => {
      const res = await request(server)
        .delete(`/api/categories/${createdCatId}`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(res.body.data.isActive).toBe(false);

      // Verify it is excluded from active list
      const listRes = await request(server)
        .get('/api/categories')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const found = listRes.body.data.find((c: any) => c.id === createdCatId);
      expect(found).toBeUndefined();
    });

    it('7. Inactive category rejected for new requests (400)', async () => {
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'AC Broken in Room 204',
          description: 'The air conditioner is leaking water onto the floor',
          categoryId: createdCatId, // Inactive
          building: 'Engineering Block',
          room: '204',
          priority: RequestPriority.MEDIUM,
        })
        .expect(400);
    });
  });

  // ==========================================
  // Request Creation & Validation (8 - 13)
  // ==========================================
  describe('Service Request Creation', () => {
    let testRequestId: number;

    it('8. Requester creates service request (201)', async () => {
      const res = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Faulty Projector in Lab 3',
          description: 'Projector turns off automatically after 5 minutes of usage',
          categoryId: 3, // IT Support
          building: 'Computing Block',
          room: 'Lab 3',
          priority: RequestPriority.HIGH,
        })
        .expect(201);

      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.title).toBe('Faulty Projector in Lab 3');
      expect(res.body.data.status).toBe(RequestStatus.OPEN);
      expect(res.body.data.requesterId).toBe(1);
      testRequestId = res.body.data.id;
    });

    it('9. Unauthenticated request rejected (401)', async () => {
      await request(server)
        .post('/api/requests')
        .send({
          title: 'Unauthenticated Request',
          description: 'No token passed in authorization header at all',
          categoryId: 1,
          building: 'Main Block',
          room: '101',
          priority: RequestPriority.LOW,
        })
        .expect(401);
    });

    it('10. Invalid category rejected (400)', async () => {
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Unknown Category Request',
          description: 'Valid description for request with non-existent category',
          categoryId: 9999,
          building: 'Main Block',
          room: '101',
          priority: RequestPriority.LOW,
        })
        .expect(400);
    });

    it('11. Invalid request fields rejected (400)', async () => {
      // Title too short
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Bad',
          description: 'Valid description for testing short title',
          categoryId: 1,
          building: 'Main Block',
          room: '101',
          priority: RequestPriority.LOW,
        })
        .expect(400);

      // Description too short (< 20 chars)
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Valid Request Title',
          description: 'Too short',
          categoryId: 1,
          building: 'Main Block',
          room: '101',
          priority: RequestPriority.LOW,
        })
        .expect(400);

      // Invalid priority enum
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Valid Request Title',
          description: 'Valid description with length greater than twenty characters',
          categoryId: 1,
          building: 'Main Block',
          room: '101',
          priority: 'URGENT', // Invalid
        })
        .expect(400);
    });

    it('12. Requester cannot spoof requesterId or status (400)', async () => {
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Spoofing Attempt',
          description: 'Trying to inject requesterId and status directly into body',
          categoryId: 1,
          building: 'Main Block',
          room: '101',
          priority: RequestPriority.LOW,
          requesterId: 99,
          status: 'RESOLVED',
        })
        .expect(400);
    });

    it('13. Initial request status is OPEN with status history', async () => {
      const res = await request(server)
        .get(`/api/requests/${testRequestId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.OPEN);
      expect(res.body.data.assignedTechnicianId).toBeNull();
      expect(res.body.data.history).toHaveLength(1);
      expect(res.body.data.history[0].oldStatus).toBeNull();
      expect(res.body.data.history[0].newStatus).toBe(RequestStatus.OPEN);
    });
  });

  // ==========================================
  // Scoped Visibility & Details (14 - 17)
  // ==========================================
  describe('Scoped Visibility and Details', () => {
    let req1Id: number;

    beforeAll(async () => {
      // Clear and re-seed to ensure controlled request records
      await seedService.seed(true);

      // Requester 1 creates a request
      const r1 = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Leaking Tap in Washroom',
          description: 'Water tap continuously drips and floods the floor area',
          categoryId: 2, // Plumbing
          building: 'Academic Block',
          room: 'Washroom 2B',
          priority: RequestPriority.MEDIUM,
        });
      req1Id = r1.body.data.id;
    });

    it('14. Requester sees only their own requests', async () => {
      // Requester 2 lists requests — should not see Requester 1's request
      const res = await request(server)
        .get('/api/requests')
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(0);
      expect(res.body.data.items).toHaveLength(0);
    });

    it('15. Dispatcher sees all requests', async () => {
      const res = await request(server)
        .get('/api/requests')
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);

      expect(res.body.data.total).toBeGreaterThanOrEqual(1);
      const found = res.body.data.items.find((r: any) => r.id === req1Id);
      expect(found).toBeDefined();
    });

    it('16. Technician visibility restrictions', async () => {
      // Technician 1 is not yet assigned to req1Id, so should see 0 items
      const res = await request(server)
        .get('/api/requests')
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(0);
    });

    it('17. Request detail authorization (403 for unauthorized users)', async () => {
      // Requester 2 cannot view Requester 1's request (403)
      await request(server)
        .get(`/api/requests/${req1Id}`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .expect(403);

      // Unassigned technician cannot view Requester 1's request (403)
      await request(server)
        .get(`/api/requests/${req1Id}`)
        .set('Authorization', `Bearer ${tech1Token}`)
        .expect(403);

      // Owning requester can view (200)
      await request(server)
        .get(`/api/requests/${req1Id}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // Dispatcher can view (200)
      await request(server)
        .get(`/api/requests/${req1Id}`)
        .set('Authorization', `Bearer ${dispatcherToken}`)
        .expect(200);
    });
  });

  // ==========================================
  // Editing and Cancellation (18 - 23)
  // ==========================================
  describe('Editing and Cancellation', () => {
    let editReqId: number;

    beforeEach(async () => {
      await seedService.seed(true);

      const r = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Broken Chair in Classroom',
          description: 'A wooden student chair has a loose leg and wobbles',
          categoryId: 4, // Furniture
          building: 'Social Sciences',
          room: 'Room 12',
          priority: RequestPriority.LOW,
        });
      editReqId = r.body.data.id;
    });

    it('18. Request editing by owning requester (200)', async () => {
      const res = await request(server)
        .patch(`/api/requests/${editReqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Broken Wooden Chair in Classroom',
          room: 'Room 14',
        })
        .expect(200);

      expect(res.body.data.title).toBe('Broken Wooden Chair in Classroom');
      expect(res.body.data.room).toBe('Room 14');
    });

    it('19. Unauthorized editing rejected (403)', async () => {
      await request(server)
        .patch(`/api/requests/${editReqId}`)
        .set('Authorization', `Bearer ${requester2Token}`)
        .send({
          title: 'Malicious Title Edit',
        })
        .expect(403);
    });

    it('20. Editing after prohibited status transition (409)', async () => {
      // Manually set status to ASSIGNED in store
      store.updateServiceRequest(editReqId, {
        status: RequestStatus.ASSIGNED,
      });

      await request(server)
        .patch(`/api/requests/${editReqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Attempting to edit assigned request',
        })
        .expect(409);
    });

    it('21. Successful cancellation (200)', async () => {
      const res = await request(server)
        .post(`/api/requests/${editReqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.status).toBe(RequestStatus.CANCELLED);
    });

    it('22. Repeated cancellation rejection (409)', async () => {
      // First cancellation
      await request(server)
        .post(`/api/requests/${editReqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      // Second cancellation on already cancelled request
      await request(server)
        .post(`/api/requests/${editReqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(409);
    });

    it('23. Status history after cancellation', async () => {
      await request(server)
        .post(`/api/requests/${editReqId}/cancel`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      const res = await request(server)
        .get(`/api/requests/${editReqId}`)
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.history).toHaveLength(2);
      expect(res.body.data.history[1].oldStatus).toBe(RequestStatus.OPEN);
      expect(res.body.data.history[1].newStatus).toBe(RequestStatus.CANCELLED);
    });
  });

  // ==========================================
  // Search, Filters, and Pagination (24 - 29)
  // ==========================================
  describe('Search, Filters, and Pagination', () => {
    beforeAll(async () => {
      await seedService.seed(true);

      // Seed 6 diverse requests by Requester 1
      const requestsData = [
        {
          title: 'Ceiling Fan Noise',
          description: 'Ceiling fan makes loud grinding noise on high speed',
          categoryId: 1, // Electrical
          building: 'Engineering Block',
          room: 'Room 101',
          priority: RequestPriority.LOW,
        },
        {
          title: 'Computer Lab Projector Flickers',
          description: 'Projector display flickers and shows yellow tint on wall',
          categoryId: 3, // IT Support
          building: 'Computing Block',
          room: 'Lab 1',
          priority: RequestPriority.HIGH,
        },
        {
          title: 'Washroom Pipe Leakage',
          description: 'Main pipe valve is cracked and leaking water constantly',
          categoryId: 2, // Plumbing
          building: 'Engineering Block',
          room: 'Washroom 1A',
          priority: RequestPriority.HIGH,
        },
        {
          title: 'Library Study Desk Broken',
          description: 'Study carrel desk partition board has snapped in two',
          categoryId: 4, // Furniture
          building: 'Central Library',
          room: 'Floor 2',
          priority: RequestPriority.LOW,
        },
      ];

      for (const reqData of requestsData) {
        await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send(reqData);
      }
    });

    it('24. Search by keyword', async () => {
      const res = await request(server)
        .get('/api/requests?search=projector')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(1);
      expect(res.body.data.items[0].title).toContain('Projector');
    });

    it('25. Filter by status', async () => {
      const res = await request(server)
        .get('/api/requests?status=OPEN')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(4);
      res.body.data.items.forEach((item: any) => {
        expect(item.status).toBe(RequestStatus.OPEN);
      });
    });

    it('26. Filter by priority', async () => {
      const res = await request(server)
        .get('/api/requests?priority=HIGH')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(2);
      res.body.data.items.forEach((item: any) => {
        expect(item.priority).toBe(RequestPriority.HIGH);
      });
    });

    it('27. Combined filters', async () => {
      const res = await request(server)
        .get('/api/requests?priority=HIGH&building=Computing Block')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(res.body.data.total).toBe(1);
      expect(res.body.data.items[0].building).toBe('Computing Block');
    });

    it('28. Pagination', async () => {
      const page1 = await request(server)
        .get('/api/requests?page=1&limit=2')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(page1.body.data.items).toHaveLength(2);
      expect(page1.body.data.total).toBe(4);
      expect(page1.body.data.totalPages).toBe(2);

      const page2 = await request(server)
        .get('/api/requests?page=2&limit=2')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(200);

      expect(page2.body.data.items).toHaveLength(2);
      expect(page2.body.data.items[0].id).not.toBe(page1.body.data.items[0].id);
    });

    it('29. Invalid pagination parameters (400)', async () => {
      await request(server)
        .get('/api/requests?page=0')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(400);

      await request(server)
        .get('/api/requests?limit=100')
        .set('Authorization', `Bearer ${requester1Token}`)
        .expect(400);
    });
  });

  // ==========================================
  // Concurrency & Active Limit (30 - 32)
  // ==========================================
  describe('Concurrency & Transaction Integrity', () => {
    beforeEach(async () => {
      await seedService.seed(true);
    });

    it('30. Concurrent request creation enforces active-request limit (max 5)', async () => {
      // Requester 1 creates 4 requests sequentially
      for (let i = 1; i <= 4; i++) {
        await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Active Request Number ${i}`,
            description: `Description for active request number ${i} testing limits`,
            categoryId: 1,
            building: 'Block A',
            room: `10${i}`,
            priority: RequestPriority.LOW,
          })
          .expect(201);
      }

      // Now requester 1 has 4 active requests.
      // Send 3 requests concurrently. Only 1 can succeed (reaching 5).
      // The other 2 must be rejected with 409 Conflict!
      const concurrentReqs = Array.from({ length: 3 }, (_, idx) =>
        request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Competing Request ${idx}`,
            description: `Description for competing concurrent request number ${idx}`,
            categoryId: 1,
            building: 'Block A',
            room: `20${idx}`,
            priority: RequestPriority.MEDIUM,
          }),
      );

      const responses = await Promise.all(concurrentReqs);
      const statuses = responses.map((r) => r.status);

      const successCount = statuses.filter((s) => s === 201).length;
      const conflictCount = statuses.filter((s) => s === 409).length;

      expect(successCount).toBe(1);
      expect(conflictCount).toBe(2);

      // Verify in store: exactly 5 active requests for requester 1
      const activeInStore = store
        .findAllServiceRequests()
        .filter(
          (r) =>
            r.requesterId === 1 &&
            r.status !== RequestStatus.CLOSED &&
            r.status !== RequestStatus.CANCELLED,
        );
      expect(activeInStore).toHaveLength(5);
    });

    it('31. Concurrent edit and cancel operations execute safely', async () => {
      const created = await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Initial Title For Race Test',
          description: 'Description for testing race conditions between edit and cancel',
          categoryId: 1,
          building: 'Block B',
          room: '202',
          priority: RequestPriority.LOW,
        })
        .expect(201);

      const reqId = created.body.data.id;

      // Fire edit and cancel at the exact same moment
      const [editRes, cancelRes] = await Promise.all([
        request(server)
          .patch(`/api/requests/${reqId}`)
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({ title: 'Edited Title During Race' }),
        request(server)
          .post(`/api/requests/${reqId}/cancel`)
          .set('Authorization', `Bearer ${requester1Token}`),
      ]);

      // Both must complete with either 200 or 409, no unhandled exceptions or 500s
      expect([200, 409]).toContain(editRes.status);
      expect([200, 409]).toContain(cancelRes.status);
    });

    it('32. Transaction rollback leaves store intact on failed creation', async () => {
      // Fill to limit (5)
      for (let i = 1; i <= 5; i++) {
        await request(server)
          .post('/api/requests')
          .set('Authorization', `Bearer ${requester1Token}`)
          .send({
            title: `Capacity Limit Fill ${i}`,
            description: `Description for filling request capacity to maximum number ${i}`,
            categoryId: 1,
            building: 'Block C',
            room: `30${i}`,
            priority: RequestPriority.LOW,
          })
          .expect(201);
      }

      const totalRequestsBefore = store.findAllServiceRequests().length;
      const totalHistoryBefore = store.findAllServiceRequests().reduce(
        (acc, r) => acc + store.findStatusHistoryByRequestId(r.id).length,
        0,
      );

      // Attempt 6th request (must fail with 409)
      await request(server)
        .post('/api/requests')
        .set('Authorization', `Bearer ${requester1Token}`)
        .send({
          title: 'Sixth Request Attempt',
          description: 'This sixth active request must be rejected with 409 conflict',
          categoryId: 1,
          building: 'Block C',
          room: '306',
          priority: RequestPriority.HIGH,
        })
        .expect(409);

      // Verify no partial records or orphan histories were added
      const totalRequestsAfter = store.findAllServiceRequests().length;
      const totalHistoryAfter = store.findAllServiceRequests().reduce(
        (acc, r) => acc + store.findStatusHistoryByRequestId(r.id).length,
        0,
      );

      expect(totalRequestsAfter).toBe(totalRequestsBefore);
      expect(totalHistoryAfter).toBe(totalHistoryBefore);
    });
  });
});
