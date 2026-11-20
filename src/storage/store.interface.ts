// ============================================
// Storage Contract (Interface)
// ============================================
// This typed interface defines WHAT the storage
// can do — without saying HOW. Any class that
// implements this interface can be used as the
// storage provider.
//
// Key design choices for the assignment:
//   - Generic CRUD for each entity type
//   - Snapshot isolation: reads return copies
//   - Transaction support: atomic multi-step ops
//     with automatic rollback on failure
//   - Concurrency safety within a single process
// ============================================

import {
  User,
  Category,
  ServiceRequest,
  StatusHistory,
  Feedback,
  AssignmentRecord,
} from '../shared/models';

/**
 * A transaction handle. While a transaction is active,
 * all reads and writes go through it. On commit, all
 * changes become visible. On rollback, nothing changes.
 */
export interface ITransaction {
  /** Make all changes in this transaction permanent. */
  commit(): void;
  /** Discard all changes in this transaction. */
  rollback(): void;
}

/**
 * The typed storage contract. Every method that reads
 * data returns a deep copy so callers cannot accidentally
 * mutate the internal store.
 */
export interface IFixFlowStore {
  // ---- Users ----
  createUser(data: Omit<User, 'id'>): User;
  findUserById(id: number): User | null;
  findUserByEmail(email: string): User | null;
  findAllUsers(): User[];
  findUsersByRole(role: string): User[];

  // ---- Categories ----
  createCategory(data: Omit<Category, 'id'>): Category;
  findCategoryById(id: number): Category | null;
  findAllCategories(): Category[];
  updateCategory(id: number, data: Partial<Omit<Category, 'id'>>): Category | null;

  // ---- Service Requests ----
  createServiceRequest(data: Omit<ServiceRequest, 'id'>): ServiceRequest;
  findServiceRequestById(id: number): ServiceRequest | null;
  findAllServiceRequests(): ServiceRequest[];
  updateServiceRequest(
    id: number,
    data: Partial<Omit<ServiceRequest, 'id'>>,
  ): ServiceRequest | null;

  // ---- Status History ----
  createStatusHistory(data: Omit<StatusHistory, 'id'>): StatusHistory;
  findStatusHistoryByRequestId(requestId: number): StatusHistory[];

  // ---- Feedback ----
  createFeedback(data: Omit<Feedback, 'id'>): Feedback;
  findFeedbackByRequestId(requestId: number): Feedback | null;
  findFeedbackByTechnicianId(technicianId: number): Feedback[];
  findAllFeedback(): Feedback[];

  // ---- Assignment Records ----
  createAssignmentRecord(data: Omit<AssignmentRecord, 'id'>): AssignmentRecord;
  findAssignmentsByRequestId(requestId: number): AssignmentRecord[];

  // ---- Transactions ----
  /**
   * Begin a transaction. While active, the store is locked
   * for other transactions (single-process mutex).
   * Returns a handle with commit() and rollback().
   */
  beginTransaction(): ITransaction;

  /**
   * Executes an async operation atomically inside a transaction with
   * concurrency queueing. Automatically commits on success and rolls
   * back on error.
   */
  runInTransaction<T>(fn: () => Promise<T> | T): Promise<T>;

  // ---- Utility ----
  /** Wipe all data and reset ID counters. Used by seed command. */
  clear(): void;
}
