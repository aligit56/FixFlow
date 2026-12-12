import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import {
  AssignmentRecord,
  Category,
  Feedback,
  ServiceRequest,
  StatusHistory,
  User,
} from '../shared/models';
import { RequestPriority, RequestStatus, UserRole } from '../shared/enums';
import { IFixFlowStore } from './store.interface';

interface UserRow extends QueryResultRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  supported_category_ids: number[] | null;
  created_at: Date;
}

interface CategoryRow extends QueryResultRow {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
}

interface ServiceRequestRow extends QueryResultRow {
  id: number;
  requester_id: number;
  title: string;
  description: string;
  category_id: number;
  building: string;
  room: string;
  priority: RequestPriority;
  status: RequestStatus;
  assigned_technician_id: number | null;
  resolved_by_technician_id: number | null;
  created_at: Date;
  updated_at: Date;
}

interface StatusHistoryRow extends QueryResultRow {
  id: number;
  request_id: number;
  old_status: RequestStatus | null;
  new_status: RequestStatus;
  actor_id: number;
  note: string | null;
  created_at: Date;
}

interface FeedbackRow extends QueryResultRow {
  id: number;
  request_id: number;
  requester_id: number;
  technician_id: number;
  rating: number;
  comment: string | null;
  created_at: Date;
}

interface AssignmentRecordRow extends QueryResultRow {
  id: number;
  request_id: number;
  technician_id: number;
  assigned_by_id: number;
  assigned_at: Date;
}

const USER_SELECT = `
  SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.created_at,
         COALESCE(
           ARRAY_AGG(usc.category_id ORDER BY usc.category_id)
             FILTER (WHERE usc.category_id IS NOT NULL),
           ARRAY[]::INTEGER[]
         ) AS supported_category_ids
  FROM users u
  LEFT JOIN user_supported_categories usc ON usc.user_id = u.id
`;

const REQUEST_SELECT = `
  SELECT id, requester_id, title, description, category_id, building, room,
         priority, status, assigned_technician_id, resolved_by_technician_id,
         created_at, updated_at
  FROM service_requests
`;

const HISTORY_SELECT = `
  SELECT id, request_id, old_status, new_status, actor_id, note, created_at
  FROM status_history
`;

const FEEDBACK_SELECT = `
  SELECT id, request_id, requester_id, technician_id, rating, comment, created_at
  FROM feedback
`;

const ASSIGNMENT_SELECT = `
  SELECT id, request_id, technician_id, assigned_by_id, assigned_at
  FROM assignment_records
`;

@Injectable()
export class PostgresStore implements IFixFlowStore, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostgresStore.name);
  private readonly transactionContext = new AsyncLocalStorage<PoolClient>();
  private readonly pool: Pool;

  constructor(configService: ConfigService) {
    const connectionString = configService.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is required when STORAGE_DRIVER=postgres. Set it in .env.',
      );
    }

    this.pool = new Pool({ connectionString });
    this.pool.on('error', (error: Error) => {
      this.logger.error('Unexpected PostgreSQL connection-pool error', error.stack);
    });
  }

  async onModuleInit(): Promise<void> {
    let client: PoolClient;
    try {
      client = await this.pool.connect();
    } catch (error) {
      try {
        await this.pool.end();
      } catch (closeError) {
        this.logger.error(
          'PostgreSQL pool cleanup failed',
          closeError instanceof Error ? closeError.stack : String(closeError),
        );
      }
      throw error;
    }

    let initializationFailed = false;
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [742901]);
      await client.query(`
        CREATE TABLE IF NOT EXISTS fixflow_schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      const migration = '001_initial_schema';
      const applied = await client.query(
        'SELECT 1 FROM fixflow_schema_migrations WHERE version = $1',
        [migration],
      );
      if (applied.rowCount === 0) {
        const sql = readFileSync(
          join(
            process.cwd(),
            'database',
            'migrations',
            '001_initial_schema.sql',
          ),
          'utf8',
        );
        await client.query(sql);
        await client.query(
          'INSERT INTO fixflow_schema_migrations (version) VALUES ($1)',
          [migration],
        );
      }

      await client.query('COMMIT');
      this.logger.log('PostgreSQL connection ready; schema migrations applied.');
    } catch (error) {
      initializationFailed = true;
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        this.logger.error(
          'PostgreSQL migration rollback failed',
          rollbackError instanceof Error
            ? rollbackError.stack
            : String(rollbackError),
        );
      }
      throw error;
    } finally {
      client.release();
      if (initializationFailed) {
        try {
          await this.pool.end();
        } catch (closeError) {
          this.logger.error(
            'PostgreSQL pool cleanup failed',
            closeError instanceof Error
              ? closeError.stack
              : String(closeError),
          );
        }
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async runInTransaction<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.transactionContext.getStore()) {
      return fn();
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [742901]);
      const result = await this.transactionContext.run(client, fn);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        this.logger.error(
          'PostgreSQL transaction rollback failed',
          rollbackError instanceof Error ? rollbackError.stack : String(rollbackError),
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async createUser(data: Omit<User, 'id'>): Promise<User> {
    const result = await this.query<UserRow>(
      `INSERT INTO users (full_name, email, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, password_hash, role, created_at,
                 ARRAY[]::INTEGER[] AS supported_category_ids`,
      [data.fullName, data.email, data.passwordHash, data.role, data.createdAt],
    );
    const user = this.mapUser(result.rows[0]);
    for (const categoryId of data.supportedCategoryIds) {
      await this.query(
        `INSERT INTO user_supported_categories (user_id, category_id)
         VALUES ($1, $2)`,
        [user.id, categoryId],
      );
    }
    return { ...user, supportedCategoryIds: [...data.supportedCategoryIds] };
  }

  async findUserById(id: number): Promise<User | null> {
    const result = await this.query<UserRow>(
      `${USER_SELECT} WHERE u.id = $1 GROUP BY u.id`,
      [id],
    );
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const result = await this.query<UserRow>(
      `${USER_SELECT} WHERE LOWER(u.email) = LOWER($1) GROUP BY u.id`,
      [email.trim()],
    );
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async findAllUsers(): Promise<User[]> {
    const result = await this.query<UserRow>(
      `${USER_SELECT} GROUP BY u.id ORDER BY u.id`,
    );
    return result.rows.map((row) => this.mapUser(row));
  }

  async findUsersByRole(role: string): Promise<User[]> {
    const result = await this.query<UserRow>(
      `${USER_SELECT} WHERE u.role = $1 GROUP BY u.id ORDER BY u.id`,
      [role],
    );
    return result.rows.map((row) => this.mapUser(row));
  }

  async createCategory(data: Omit<Category, 'id'>): Promise<Category> {
    const result = await this.query<CategoryRow>(
      `INSERT INTO categories (name, description, is_active)
       VALUES ($1, $2, $3)
       RETURNING id, name, description, is_active`,
      [data.name, data.description, data.isActive],
    );
    return this.mapCategory(result.rows[0]);
  }

  async findCategoryById(id: number): Promise<Category | null> {
    const result = await this.query<CategoryRow>(
      'SELECT id, name, description, is_active FROM categories WHERE id = $1',
      [id],
    );
    return result.rows[0] ? this.mapCategory(result.rows[0]) : null;
  }

  async findAllCategories(): Promise<Category[]> {
    const result = await this.query<CategoryRow>(
      'SELECT id, name, description, is_active FROM categories ORDER BY id',
    );
    return result.rows.map((row) => this.mapCategory(row));
  }

  async updateCategory(
    id: number,
    data: Partial<Omit<Category, 'id'>>,
  ): Promise<Category | null> {
    const columns: Record<keyof typeof data, string> = {
      name: 'name',
      description: 'description',
      isActive: 'is_active',
    };
    const entries = Object.entries(data) as Array<
      [keyof typeof data, string | boolean]
    >;
    if (entries.length === 0) return this.findCategoryById(id);

    const setClause = entries
      .map(([key], index) => `${columns[key]} = $${index + 1}`)
      .join(', ');
    const result = await this.query<CategoryRow>(
      `UPDATE categories SET ${setClause} WHERE id = $${entries.length + 1}
       RETURNING id, name, description, is_active`,
      [...entries.map(([, value]) => value), id],
    );
    return result.rows[0] ? this.mapCategory(result.rows[0]) : null;
  }

  async createServiceRequest(
    data: Omit<ServiceRequest, 'id'>,
  ): Promise<ServiceRequest> {
    const result = await this.query<ServiceRequestRow>(
      `INSERT INTO service_requests (
         requester_id, title, description, category_id, building, room, priority,
         status, assigned_technician_id, resolved_by_technician_id, created_at,
         updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        data.requesterId,
        data.title,
        data.description,
        data.categoryId,
        data.building,
        data.room,
        data.priority,
        data.status,
        data.assignedTechnicianId,
        data.resolvedByTechnicianId,
        data.createdAt,
        data.updatedAt,
      ],
    );
    return this.mapServiceRequest(result.rows[0]);
  }

  async findServiceRequestById(id: number): Promise<ServiceRequest | null> {
    const result = await this.query<ServiceRequestRow>(
      `${REQUEST_SELECT} WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? this.mapServiceRequest(result.rows[0]) : null;
  }

  async findAllServiceRequests(): Promise<ServiceRequest[]> {
    const result = await this.query<ServiceRequestRow>(
      `${REQUEST_SELECT} ORDER BY id`,
    );
    return result.rows.map((row) => this.mapServiceRequest(row));
  }

  async updateServiceRequest(
    id: number,
    data: Partial<Omit<ServiceRequest, 'id'>>,
  ): Promise<ServiceRequest | null> {
    const columns: Record<keyof typeof data, string> = {
      requesterId: 'requester_id',
      title: 'title',
      description: 'description',
      categoryId: 'category_id',
      building: 'building',
      room: 'room',
      priority: 'priority',
      status: 'status',
      assignedTechnicianId: 'assigned_technician_id',
      resolvedByTechnicianId: 'resolved_by_technician_id',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    };
    const entries = Object.entries(data) as Array<
      [keyof typeof data, string | number | Date | null]
    >;
    if (entries.length === 0) return this.findServiceRequestById(id);

    const setClause = entries
      .map(([key], index) => `${columns[key]} = $${index + 1}`)
      .join(', ');
    const result = await this.query<ServiceRequestRow>(
      `UPDATE service_requests SET ${setClause} WHERE id = $${entries.length + 1}
       RETURNING *`,
      [...entries.map(([, value]) => value), id],
    );
    return result.rows[0] ? this.mapServiceRequest(result.rows[0]) : null;
  }

  async createStatusHistory(
    data: Omit<StatusHistory, 'id'>,
  ): Promise<StatusHistory> {
    const result = await this.query<StatusHistoryRow>(
      `INSERT INTO status_history
         (request_id, old_status, new_status, actor_id, note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, request_id, old_status, new_status, actor_id, note, created_at`,
      [
        data.requestId,
        data.oldStatus,
        data.newStatus,
        data.actorId,
        data.note,
        data.createdAt,
      ],
    );
    return this.mapStatusHistory(result.rows[0]);
  }

  async findStatusHistoryByRequestId(
    requestId: number,
  ): Promise<StatusHistory[]> {
    const result = await this.query<StatusHistoryRow>(
      `${HISTORY_SELECT} WHERE request_id = $1 ORDER BY created_at, id`,
      [requestId],
    );
    return result.rows.map((row) => this.mapStatusHistory(row));
  }

  async createFeedback(data: Omit<Feedback, 'id'>): Promise<Feedback> {
    const result = await this.query<FeedbackRow>(
      `INSERT INTO feedback
         (request_id, requester_id, technician_id, rating, comment, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, request_id, requester_id, technician_id, rating, comment, created_at`,
      [
        data.requestId,
        data.requesterId,
        data.technicianId,
        data.rating,
        data.comment,
        data.createdAt,
      ],
    );
    return this.mapFeedback(result.rows[0]);
  }

  async findFeedbackByRequestId(requestId: number): Promise<Feedback | null> {
    const result = await this.query<FeedbackRow>(
      `${FEEDBACK_SELECT} WHERE request_id = $1`,
      [requestId],
    );
    return result.rows[0] ? this.mapFeedback(result.rows[0]) : null;
  }

  async findFeedbackByTechnicianId(
    technicianId: number,
  ): Promise<Feedback[]> {
    const result = await this.query<FeedbackRow>(
      `${FEEDBACK_SELECT} WHERE technician_id = $1 ORDER BY id`,
      [technicianId],
    );
    return result.rows.map((row) => this.mapFeedback(row));
  }

  async findAllFeedback(): Promise<Feedback[]> {
    const result = await this.query<FeedbackRow>(
      `${FEEDBACK_SELECT} ORDER BY id`,
    );
    return result.rows.map((row) => this.mapFeedback(row));
  }

  async createAssignmentRecord(
    data: Omit<AssignmentRecord, 'id'>,
  ): Promise<AssignmentRecord> {
    const result = await this.query<AssignmentRecordRow>(
      `INSERT INTO assignment_records
         (request_id, technician_id, assigned_by_id, assigned_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, request_id, technician_id, assigned_by_id, assigned_at`,
      [data.requestId, data.technicianId, data.assignedById, data.assignedAt],
    );
    return this.mapAssignmentRecord(result.rows[0]);
  }

  async findAssignmentsByRequestId(
    requestId: number,
  ): Promise<AssignmentRecord[]> {
    const result = await this.query<AssignmentRecordRow>(
      `${ASSIGNMENT_SELECT} WHERE request_id = $1 ORDER BY assigned_at, id`,
      [requestId],
    );
    return result.rows.map((row) => this.mapAssignmentRecord(row));
  }

  async clear(): Promise<void> {
    await this.query(`
      TRUNCATE TABLE
        assignment_records,
        feedback,
        status_history,
        service_requests,
        user_supported_categories,
        categories,
        users
      RESTART IDENTITY CASCADE
    `);
  }

  private query<T extends QueryResultRow>(
    text: string,
    values: unknown[] = [],
  ): Promise<QueryResult<T>> {
    const client = this.transactionContext.getStore();
    return client
      ? client.query<T>(text, values)
      : this.pool.query<T>(text, values);
  }

  private mapUser(row: UserRow): User {
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      supportedCategoryIds: (row.supported_category_ids ?? []).map(Number),
      createdAt: row.created_at,
    };
  }

  private mapCategory(row: CategoryRow): Category {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      isActive: row.is_active,
    };
  }

  private mapServiceRequest(row: ServiceRequestRow): ServiceRequest {
    return {
      id: row.id,
      requesterId: row.requester_id,
      title: row.title,
      description: row.description,
      categoryId: row.category_id,
      building: row.building,
      room: row.room,
      priority: row.priority,
      status: row.status,
      assignedTechnicianId: row.assigned_technician_id,
      resolvedByTechnicianId: row.resolved_by_technician_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapStatusHistory(row: StatusHistoryRow): StatusHistory {
    return {
      id: row.id,
      requestId: row.request_id,
      oldStatus: row.old_status,
      newStatus: row.new_status,
      actorId: row.actor_id,
      note: row.note,
      createdAt: row.created_at,
    };
  }

  private mapFeedback(row: FeedbackRow): Feedback {
    return {
      id: row.id,
      requestId: row.request_id,
      requesterId: row.requester_id,
      technicianId: row.technician_id,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at,
    };
  }

  private mapAssignmentRecord(row: AssignmentRecordRow): AssignmentRecord {
    return {
      id: row.id,
      requestId: row.request_id,
      technicianId: row.technician_id,
      assignedById: row.assigned_by_id,
      assignedAt: row.assigned_at,
    };
  }
}
