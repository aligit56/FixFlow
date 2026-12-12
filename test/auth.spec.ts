import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FIXFLOW_STORE, IFixFlowStore } from '../src/storage';
import { UserRole } from '../src/shared/enums';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../src/auth';
import { SeedService } from '../src/users/seed.service';

// Test controller to verify @Roles() guard enforcement
@Controller('test-role')
@UseGuards(JwtAuthGuard, RolesGuard)
class TestRoleController {
  @Get('dispatcher-only')
  @Roles(UserRole.DISPATCHER)
  dispatcherOnly(@CurrentUser() user: any) {
    return { message: 'Dispatcher access granted', user };
  }

  @Get('technician-only')
  @Roles(UserRole.TECHNICIAN)
  technicianOnly(@CurrentUser() user: any) {
    return { message: 'Technician access granted', user };
  }
}

describe('Phase 2 — Authentication and Role Authorization', () => {
  let app: INestApplication;
  let server: any;
  let store: IFixFlowStore;
  let jwtService: JwtService;
  let seedService: SeedService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestRoleController],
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
    jwtService = moduleFixture.get<JwtService>(JwtService);
    seedService = moduleFixture.get<SeedService>(SeedService);

    // Ensure database is in fresh seeded state
    await seedService.seed(true);
  });

  afterAll(async () => {
    await app.close();
  });

  // ==========================================
  // Test 1: Successful requester registration
  // ==========================================
  describe('1. Successful requester registration', () => {
    it('should register a new requester with HTTP 201', async () => {
      const res = await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Alice Springs',
          email: 'alice@example.com',
          password: 'Password123',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.fullName).toBe('Alice Springs');
      expect(res.body.data.email).toBe('alice@example.com');
      expect(res.body.data.role).toBe(UserRole.REQUESTER);
      expect(res.body.data.supportedCategoryIds).toEqual([]);
      expect(res.body.data.passwordHash).toBeUndefined();
      expect(res.body.data.password).toBeUndefined();
    });
  });

  // ==========================================
  // Test 2: Duplicate email rejection
  // ==========================================
  describe('2. Duplicate email rejection', () => {
    it('should reject duplicate email with HTTP 409 Conflict', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Alice Duplicate',
          email: 'alice@example.com',
          password: 'Password123',
        })
        .expect(409);
    });
  });

  // ==========================================
  // Test 3: Case-insensitive duplicate email rejection
  // ==========================================
  describe('3. Case-insensitive duplicate email rejection', () => {
    it('should reject email with different casing/whitespace with HTTP 409', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Alice Upper',
          email: '   ALICE@EXAMPLE.COM   ',
          password: 'Password123',
        })
        .expect(409);
    });
  });

  // ==========================================
  // Test 4: Invalid registration fields
  // ==========================================
  describe('4. Invalid registration fields', () => {
    it('should reject name shorter than 3 characters', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Al',
          email: 'valid1@example.com',
          password: 'Password123',
        })
        .expect(400);
    });

    it('should reject whitespace-only name', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: '     ',
          email: 'valid2@example.com',
          password: 'Password123',
        })
        .expect(400);
    });

    it('should reject invalid email format', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Valid Name',
          email: 'not-an-email',
          password: 'Password123',
        })
        .expect(400);
    });

    it('should reject password shorter than 8 characters', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Valid Name',
          email: 'valid3@example.com',
          password: 'Pass1',
        })
        .expect(400);
    });

    it('should reject password without digits', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Valid Name',
          email: 'valid4@example.com',
          password: 'PasswordOnly',
        })
        .expect(400);
    });

    it('should reject password without letters', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Valid Name',
          email: 'valid5@example.com',
          password: '1234567890',
        })
        .expect(400);
    });
  });

  // ==========================================
  // Test 5: Registration with unauthorized role field
  // ==========================================
  describe('5. Registration with unauthorized role field', () => {
    it('should reject attempt to pass role in registration body with HTTP 400', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Hacker User',
          email: 'hacker@example.com',
          password: 'Password123',
          role: 'DISPATCHER',
        })
        .expect(400);
    });

    it('should reject attempt to pass arbitrary extra fields with HTTP 400', async () => {
      await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Injected User',
          email: 'inject@example.com',
          password: 'Password123',
          id: 999,
          passwordHash: 'fakehash',
        })
        .expect(400);
    });
  });

  // ==========================================
  // Test 6: Successful login
  // ==========================================
  describe('6. Successful login', () => {
    it('should authenticate valid credentials and return JWT with HTTP 200', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'Password123',
        })
        .expect(200);

      expect(res.body.data).toHaveProperty('accessToken');
      expect(typeof res.body.data.accessToken).toBe('string');
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user.email).toBe('alice@example.com');
      expect(res.body.data.user.passwordHash).toBeUndefined();
    });
  });

  // ==========================================
  // Test 7: Incorrect password
  // ==========================================
  describe('7. Incorrect password', () => {
    it('should reject wrong password with HTTP 401', async () => {
      await request(server)
        .post('/api/auth/login')
        .send({
          email: 'alice@example.com',
          password: 'WrongPassword99',
        })
        .expect(401);
    });

    it('should reject non-existent user with HTTP 401', async () => {
      await request(server)
        .post('/api/auth/login')
        .send({
          email: 'ghost@example.com',
          password: 'Password123',
        })
        .expect(401);
    });
  });

  // ==========================================
  // Test 8: Missing JWT
  // ==========================================
  describe('8. Missing JWT', () => {
    it('should reject requests without token with HTTP 401', async () => {
      await request(server).get('/api/auth/me').expect(401);
    });
  });

  // ==========================================
  // Test 9: Invalid JWT
  // ==========================================
  describe('9. Invalid JWT', () => {
    it('should reject malformed or fake token with HTTP 401', async () => {
      await request(server)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer totally.fake.jwt')
        .expect(401);
    });
  });

  // ==========================================
  // Test 10: Expired JWT
  // ==========================================
  describe('10. Expired JWT', () => {
    it('should reject an expired token with HTTP 401', async () => {
      const expiredToken = jwtService.sign(
        { sub: 1, email: 'requester1@fixflow.com', role: UserRole.REQUESTER },
        { expiresIn: '-10s' },
      );

      await request(server)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);
    });
  });

  // ==========================================
  // Test 11: Authenticated profile retrieval
  // ==========================================
  describe('11. Authenticated profile retrieval', () => {
    it('should return current user safe profile with HTTP 200', async () => {
      const loginRes = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'requester1@fixflow.com',
          password: 'Password123',
        })
        .expect(200);

      const token = loginRes.body.data.accessToken;

      const profileRes = await request(server)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(profileRes.body.data.email).toBe('requester1@fixflow.com');
      expect(profileRes.body.data.role).toBe(UserRole.REQUESTER);
      expect(profileRes.body.data.passwordHash).toBeUndefined();
    });
  });

  // ==========================================
  // Test 12: Unauthorized role access
  // ==========================================
  describe('12. Unauthorized role access', () => {
    it('should return HTTP 403 when REQUESTER tries to access DISPATCHER route', async () => {
      const loginRes = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'requester1@fixflow.com',
          password: 'Password123',
        })
        .expect(200);

      const token = loginRes.body.data.accessToken;

      await request(server)
        .get('/api/test-role/dispatcher-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('should return HTTP 200 when DISPATCHER accesses DISPATCHER route', async () => {
      const loginRes = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'dispatcher@fixflow.com',
          password: 'Password123',
        })
        .expect(200);

      const token = loginRes.body.data.accessToken;

      const res = await request(server)
        .get('/api/test-role/dispatcher-only')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.message).toBe('Dispatcher access granted');
    });
  });

  // ==========================================
  // Test 13: Seeded technician login
  // ==========================================
  describe('13. Seeded technician login', () => {
    it('should login seeded technician and verify supported categories', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'tech1@fixflow.com',
          password: 'Password123',
        })
        .expect(200);

      expect(res.body.data.user.role).toBe(UserRole.TECHNICIAN);
      expect(res.body.data.user.supportedCategoryIds).toEqual([1, 3]);
    });
  });

  // ==========================================
  // Test 14: Seeded dispatcher login
  // ==========================================
  describe('14. Seeded dispatcher login', () => {
    it('should login seeded dispatcher successfully', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'dispatcher@fixflow.com',
          password: 'Password123',
        })
        .expect(200);

      expect(res.body.data.user.role).toBe(UserRole.DISPATCHER);
      expect(res.body.data.user.fullName).toBe('Campus Facilities Dispatcher');
    });
  });

  // ==========================================
  // Test 15: Concurrent registration attempts
  // ==========================================
  describe('15. Concurrent registration attempts', () => {
    it('should allow only one registration and reject duplicates with HTTP 409', async () => {
      const targetEmail = 'concurrent.user@example.com';
      const requests = Array.from({ length: 5 }, (_, i) =>
        request(server)
          .post('/api/auth/register')
          .send({
            fullName: `Concurrent ${i}`,
            email: targetEmail,
            password: 'Password123',
          }),
      );

      const responses = await Promise.all(requests);
      const statuses = responses.map((r) => r.status);

      // Exactly one must be 201 Created
      const successCount = statuses.filter((s) => s === 201).length;
      // All other four must be 409 Conflict
      const conflictCount = statuses.filter((s) => s === 409).length;

      expect(successCount).toBe(1);
      expect(conflictCount).toBe(4);

      // Store must contain only 1 user with this email
      const allMatches = (await store.findAllUsers()).filter(
        (u) => u.email === targetEmail,
      );
      expect(allMatches.length).toBe(1);
    });
  });

  // ==========================================
  // Test 16: Password hashes excluded from responses
  // ==========================================
  describe('16. Password hashes excluded from responses', () => {
    it('should never expose passwordHash in register, login, or me endpoints', async () => {
      // 1. Register check
      const reg = await request(server)
        .post('/api/auth/register')
        .send({
          fullName: 'Security Check',
          email: 'security@example.com',
          password: 'Password123',
        })
        .expect(201);
      expect(reg.body.data.passwordHash).toBeUndefined();

      // 2. Login check
      const log = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'security@example.com',
          password: 'Password123',
        })
        .expect(200);
      expect(log.body.data.user.passwordHash).toBeUndefined();

      // 3. Me check
      const me = await request(server)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${log.body.data.accessToken}`)
        .expect(200);
      expect(me.body.data.passwordHash).toBeUndefined();
    });
  });
});
