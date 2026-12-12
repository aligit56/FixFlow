// ============================================
// Phase 1 Tests — Application, Health, Storage
// ============================================

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { IsNotEmpty, IsString } from 'class-validator';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, IFixFlowStore, InMemoryStore } from '../src/storage';
import { RequestStatus, RequestPriority, UserRole } from '../src/shared/enums';
import { SeedService } from '../src/users/seed.service';

describe('Phase 1 — FixFlow Foundation', () => {
  let app: INestApplication;
  let moduleFixture: TestingModule;
  let server: any;
  let store: InMemoryStore;
  let seedService: SeedService;

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    server = app.getHttpAdapter().getInstance();
    store = moduleFixture.get<InMemoryStore>(FIXFLOW_STORE);
    seedService = moduleFixture.get<SeedService>(SeedService);
  });

  afterAll(async () => {
    await app.close();
  });

  // ==========================================
  // Test 1: Application bootstrap
  // ==========================================
  describe('Application Bootstrap', () => {
    it('should bootstrap the NestJS application', () => {
      expect(app).toBeDefined();
    });
  });

  // ==========================================
  // Test 2: Health endpoint
  // ==========================================
  describe('GET /api/health', () => {
    it('should return the health payload in a success envelope', async () => {
      return request(server)
        .get('/api/health')
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toEqual({ status: 'ok' });
          expect(res.body.requestId).toBe(res.headers['x-request-id']);
        });
    });
  });

  // ==========================================
  // Test 3: Global API prefix
  // ==========================================
  describe('Global API Prefix', () => {
    it('should respond at /api/health but NOT at /health', async () => {
      // /api/health should work
      await request(server).get('/api/health').expect(200);

      // /health without prefix should 404
      await request(server).get('/health').expect(404);
    });
  });

  // ==========================================
  // Test 4: ValidationPipe configuration
  // ==========================================
  describe('ValidationPipe', () => {
    it('should transform, whitelist, and forbid non-whitelisted properties', async () => {
      class TestDto {
        @IsString()
        @IsNotEmpty()
        name!: string;
      }

      const pipe = new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      });

      // Valid input
      const valid = await pipe.transform(
        { name: 'FixFlow' },
        { type: 'body', metatype: TestDto },
      );
      expect(valid.name).toBe('FixFlow');

      // Unknown property should throw error due to forbidNonWhitelisted
      await expect(
        pipe.transform(
          { name: 'FixFlow', hackerField: 'injected' },
          { type: 'body', metatype: TestDto },
        ),
      ).rejects.toThrow();
    });
  });

  // ==========================================
  // Test 5: FIXFLOW_STORE provider injection
  // ==========================================
  describe('FIXFLOW_STORE Injection', () => {
    it('should resolve the FIXFLOW_STORE token to a store instance', () => {
      expect(store).toBeDefined();
      expect(typeof store.createUser).toBe('function');
      expect(typeof store.createCategory).toBe('function');
      expect(typeof store.createServiceRequest).toBe('function');
      expect(typeof store.beginTransaction).toBe('function');
      expect(typeof store.clear).toBe('function');
    });
  });

  // ==========================================
  // Test 6: Custom token replaceability
  // ==========================================
  describe('FIXFLOW_STORE Replaceability', () => {
    it('should allow swapping the store binding with a fake implementation', async () => {
      // A minimal fake store that only tracks createUser calls
      const fakeStore: Partial<IFixFlowStore> = {
        createUser: jest.fn().mockReturnValue({
          id: 999,
          fullName: 'Fake User',
          email: 'fake@test.com',
          passwordHash: 'hashed',
          role: UserRole.REQUESTER,
          supportedCategoryIds: [],
          createdAt: new Date(),
        }),
        clear: jest.fn(),
      };

      // Build a new module with the fake store
      const moduleFixture = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(FIXFLOW_STORE)
        .useValue(fakeStore)
        .compile();

      const fakeApp = moduleFixture.createNestApplication();
      await fakeApp.init();

      // Retrieve the injected store and an actual business service (CategoriesService)
      const injectedStore =
        moduleFixture.get<IFixFlowStore>(FIXFLOW_STORE);
      const { CategoriesService } = await import('../src/categories');
      const categoriesService = moduleFixture.get(CategoriesService);

      (fakeStore as any).findAllCategories = jest.fn().mockReturnValue([
        {
          id: 777,
          name: 'Swapped Fake Category',
          description: 'Served from replacement FIXFLOW_STORE provider',
          isActive: true,
        },
      ]);

      const categories = await categoriesService.findAllActive();
      expect(categories).toHaveLength(1);
      expect(categories[0].id).toBe(777);
      expect(categories[0].name).toBe('Swapped Fake Category');
      expect((fakeStore as any).findAllCategories).toHaveBeenCalledTimes(1);

      const user = await injectedStore.createUser({
        fullName: 'Test',
        email: 'test@test.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      expect(user.id).toBe(999);
      expect(user.fullName).toBe('Fake User');
      expect(fakeStore.createUser).toHaveBeenCalledTimes(1);

      await fakeApp.close();
    });

    it('should fail startup clearly when JWT_SECRET is missing or empty', async () => {
      const { ConfigService } = await import('@nestjs/config');
      const { getRequiredJwtSecret } = await import('../src/auth/auth.config');
      const emptyConfig = { get: () => '' } as unknown as InstanceType<typeof ConfigService>;
      const missingConfig = { get: () => undefined } as unknown as InstanceType<typeof ConfigService>;

      expect(() => getRequiredJwtSecret(emptyConfig)).toThrow(
        /JWT_SECRET environment variable is required/,
      );
      expect(() => getRequiredJwtSecret(missingConfig)).toThrow(
        /JWT_SECRET environment variable is required/,
      );
    });
  });

  // ==========================================
  // Test 7: Storage snapshot isolation
  // ==========================================
  describe('Storage Snapshot Isolation', () => {
    beforeEach(() => {
      store.clear();
    });

    it('should return deep copies — mutating returned data should NOT affect the store', () => {
      const created = store.createUser({
        fullName: 'Alice',
        email: 'alice@example.com',
        passwordHash: 'hashed123',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      // Mutate the returned object
      created.fullName = 'MUTATED';
      created.email = 'MUTATED@evil.com';

      // Retrieve from store — should be untouched
      const retrieved = store.findUserById(created.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.fullName).toBe('Alice');
      expect(retrieved!.email).toBe('alice@example.com');
    });

    it('should return independent copies on each read', () => {
      store.createCategory({
        name: 'Electrical',
        description: 'Electrical maintenance',
        isActive: true,
      });

      const read1 = store.findAllCategories();
      const read2 = store.findAllCategories();

      // They should be equal in content
      expect(read1).toEqual(read2);

      // But they should be different object references
      read1[0].name = 'CHANGED';
      expect(read2[0].name).toBe('Electrical');
    });
  });

  // ==========================================
  // Test 8: Atomic storage operations
  // ==========================================
  describe('Atomic Storage Operations', () => {
    beforeEach(() => {
      store.clear();
    });

    it('should persist changes after transaction commit', () => {
      const tx = store.beginTransaction();

      store.createUser({
        fullName: 'Bob',
        email: 'bob@example.com',
        passwordHash: 'hash',
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [1, 2],
        createdAt: new Date(),
      });

      store.createCategory({
        name: 'Plumbing',
        description: 'Fix water issues',
        isActive: true,
      });

      tx.commit();

      // Data should be there after commit
      expect(store.findAllUsers()).toHaveLength(1);
      expect(store.findAllCategories()).toHaveLength(1);
    });

    it('should allow multiple operations in a single transaction', () => {
      const tx = store.beginTransaction();

      // Create multiple records atomically
      const user1 = store.createUser({
        fullName: 'User One',
        email: 'one@example.com',
        passwordHash: 'hash1',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      const user2 = store.createUser({
        fullName: 'User Two',
        email: 'two@example.com',
        passwordHash: 'hash2',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      tx.commit();

      expect(store.findAllUsers()).toHaveLength(2);
      expect(user1.id).not.toBe(user2.id);
    });
  });

  // ==========================================
  // Test 9: Transaction rollback
  // ==========================================
  describe('Transaction Rollback', () => {
    beforeEach(() => {
      store.clear();
    });

    it('should discard all changes on rollback', () => {
      // Add some data before the transaction
      store.createUser({
        fullName: 'PreExisting',
        email: 'pre@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      expect(store.findAllUsers()).toHaveLength(1);

      // Start a transaction and add more data
      const tx = store.beginTransaction();

      store.createUser({
        fullName: 'ShouldVanish',
        email: 'vanish@example.com',
        passwordHash: 'hash',
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      store.createCategory({
        name: 'Ghost Category',
        description: 'Should not exist after rollback',
        isActive: true,
      });

      // During the transaction we can see the new data
      expect(store.findAllUsers()).toHaveLength(2);
      expect(store.findAllCategories()).toHaveLength(1);

      // Rollback!
      tx.rollback();

      // Only the pre-existing user should remain
      expect(store.findAllUsers()).toHaveLength(1);
      expect(store.findAllUsers()[0].fullName).toBe('PreExisting');
      expect(store.findAllCategories()).toHaveLength(0);
    });

    it('should restore ID counters on rollback', () => {
      const user1 = store.createUser({
        fullName: 'First',
        email: 'first@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      const nextIdBefore = user1.id + 1;

      const tx = store.beginTransaction();

      // Create and discard
      store.createUser({
        fullName: 'Temp',
        email: 'temp@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      tx.rollback();

      // Create again — ID counter should be restored
      const user2 = store.createUser({
        fullName: 'Second',
        email: 'second@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      expect(user2.id).toBe(nextIdBefore);
    });

    it('should throw when starting a nested transaction', () => {
      const tx = store.beginTransaction();
      expect(() => store.beginTransaction()).toThrow();
      tx.rollback();
    });
  });

  describe('Representative demo request seeding', () => {
    it('preserves existing users during non-forced seeding', async () => {
      store.clear();
      const existing = store.createUser({
        fullName: 'Existing User',
        email: 'existing@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      await seedService.seed(false);

      expect(store.findUserById(existing.id)?.email).toBe(existing.email);
      expect(store.findAllCategories()).toHaveLength(4);
    });

    it('seeds each main request status with matching audit and assignment data', async () => {
      await seedService.seed(true, true);

      const requests = store.findAllServiceRequests();
      expect(requests).toHaveLength(5);
      expect(new Set(requests.map((item) => item.status))).toEqual(
        new Set([
          RequestStatus.OPEN,
          RequestStatus.ASSIGNED,
          RequestStatus.IN_PROGRESS,
          RequestStatus.RESOLVED,
          RequestStatus.CLOSED,
        ]),
      );
      expect(
        requests.flatMap((item) =>
          store.findStatusHistoryByRequestId(item.id),
        ),
      ).toHaveLength(15);
      expect(
        requests.flatMap((item) =>
          store.findAssignmentsByRequestId(item.id),
        ),
      ).toHaveLength(4);
      expect(store.findAllFeedback()).toHaveLength(1);
    });
  });

  // ==========================================
  // Test 10: Unique ID generation
  // ==========================================
  describe('Unique ID Generation', () => {
    beforeEach(() => {
      store.clear();
    });

    it('should generate unique, incrementing IDs for users', () => {
      const ids: number[] = [];
      for (let i = 0; i < 5; i++) {
        const user = store.createUser({
          fullName: `User ${i}`,
          email: `user${i}@example.com`,
          passwordHash: 'hash',
          role: UserRole.REQUESTER,
          supportedCategoryIds: [],
          createdAt: new Date(),
        });
        ids.push(user.id);
      }

      // All IDs should be unique
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(5);

      // IDs should be incrementing
      for (let i = 1; i < ids.length; i++) {
        expect(ids[i]).toBeGreaterThan(ids[i - 1]);
      }
    });

    it('should generate independent ID sequences per entity type', () => {
      const user = store.createUser({
        fullName: 'Test User',
        email: 'test@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      const category = store.createCategory({
        name: 'Test Category',
        description: 'A test category for validation',
        isActive: true,
      });

      // Both should start at 1 (independent counters)
      expect(user.id).toBe(1);
      expect(category.id).toBe(1);
    });

    it('should maintain stable IDs — clearing resets counters', () => {
      store.createUser({
        fullName: 'Before',
        email: 'before@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      store.clear();

      const after = store.createUser({
        fullName: 'After',
        email: 'after@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      expect(after.id).toBe(1);
    });
  });

  // ==========================================
  // Additional: CRUD operations
  // ==========================================
  describe('Storage CRUD Operations', () => {
    beforeEach(() => {
      store.clear();
    });

    it('should find user by email (case-insensitive)', () => {
      store.createUser({
        fullName: 'Test',
        email: 'Test@Example.COM',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      const found = store.findUserByEmail('test@example.com');
      expect(found).not.toBeNull();
      expect(found!.fullName).toBe('Test');
    });

    it('should return null for non-existent records', () => {
      expect(store.findUserById(999)).toBeNull();
      expect(store.findCategoryById(999)).toBeNull();
      expect(store.findServiceRequestById(999)).toBeNull();
      expect(store.findFeedbackByRequestId(999)).toBeNull();
    });

    it('should update categories correctly', () => {
      const cat = store.createCategory({
        name: 'Old Name',
        description: 'Old description text',
        isActive: true,
      });

      const updated = store.updateCategory(cat.id, {
        name: 'New Name',
        isActive: false,
      });

      expect(updated).not.toBeNull();
      expect(updated!.name).toBe('New Name');
      expect(updated!.isActive).toBe(false);
      expect(updated!.description).toBe('Old description text');
    });

    it('should create and retrieve service requests', () => {
      const req = store.createServiceRequest({
        requesterId: 1,
        title: 'Fix projector',
        description: 'The projector in Room 101 is broken',
        categoryId: 1,
        building: 'Main Building',
        room: '101',
        priority: RequestPriority.HIGH,
        status: RequestStatus.OPEN,
        assignedTechnicianId: null,
        resolvedByTechnicianId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      expect(req.id).toBe(1);
      expect(req.status).toBe(RequestStatus.OPEN);

      const found = store.findServiceRequestById(req.id);
      expect(found).not.toBeNull();
      expect(found!.title).toBe('Fix projector');
    });

    it('should create and retrieve status history in chronological order', () => {
      const now = new Date();

      store.createStatusHistory({
        requestId: 1,
        oldStatus: null,
        newStatus: RequestStatus.OPEN,
        actorId: 1,
        note: 'Request created',
        createdAt: new Date(now.getTime()),
      });

      store.createStatusHistory({
        requestId: 1,
        oldStatus: RequestStatus.OPEN,
        newStatus: RequestStatus.ASSIGNED,
        actorId: 2,
        note: 'Assigned to technician',
        createdAt: new Date(now.getTime() + 1000),
      });

      const history = store.findStatusHistoryByRequestId(1);
      expect(history).toHaveLength(2);
      expect(history[0].newStatus).toBe(RequestStatus.OPEN);
      expect(history[1].newStatus).toBe(RequestStatus.ASSIGNED);
    });

    it('should filter users by role', () => {
      store.createUser({
        fullName: 'Requester',
        email: 'req@example.com',
        passwordHash: 'hash',
        role: UserRole.REQUESTER,
        supportedCategoryIds: [],
        createdAt: new Date(),
      });

      store.createUser({
        fullName: 'Tech',
        email: 'tech@example.com',
        passwordHash: 'hash',
        role: UserRole.TECHNICIAN,
        supportedCategoryIds: [1],
        createdAt: new Date(),
      });

      const requesters = store.findUsersByRole(UserRole.REQUESTER);
      const technicians = store.findUsersByRole(UserRole.TECHNICIAN);

      expect(requesters).toHaveLength(1);
      expect(requesters[0].fullName).toBe('Requester');
      expect(technicians).toHaveLength(1);
      expect(technicians[0].fullName).toBe('Tech');
    });
  });
});
