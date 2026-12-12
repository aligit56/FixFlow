// ============================================
// Storage Contract (Interface)
// ============================================
// This typed interface defines WHAT the storage
// can do — without saying HOW. Any class that
// implements this interface can be used as the
// storage provider.
//
// Key design choices:
//   - CRUD methods support synchronous and asynchronous providers
//   - Multi-step writes use runInTransaction for atomicity
// ============================================

import {
  User,
  Category,
  ServiceRequest,
  StatusHistory,
  Feedback,
  AssignmentRecord,
} from '../shared/models';

export type MaybePromise<T> = T | Promise<T>;

/**
 * Manual transaction handle used by the in-memory implementation.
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
  createUser(data: Omit<User, 'id'>): MaybePromise<User>;
  findUserById(id: number): MaybePromise<User | null>;
  findUserByEmail(email: string): MaybePromise<User | null>;
  findAllUsers(): MaybePromise<User[]>;
  findUsersByRole(role: string): MaybePromise<User[]>;

  // ---- Categories ----
  createCategory(data: Omit<Category, 'id'>): MaybePromise<Category>;
  findCategoryById(id: number): MaybePromise<Category | null>;
  findAllCategories(): MaybePromise<Category[]>;
  updateCategory(
    id: number,
    data: Partial<Omit<Category, 'id'>>,
  ): MaybePromise<Category | null>;

  // ---- Service Requests ----
  createServiceRequest(
    data: Omit<ServiceRequest, 'id'>,
  ): MaybePromise<ServiceRequest>;
  findServiceRequestById(id: number): MaybePromise<ServiceRequest | null>;
  findAllServiceRequests(): MaybePromise<ServiceRequest[]>;
  updateServiceRequest(
    id: number,
    data: Partial<Omit<ServiceRequest, 'id'>>,
  ): MaybePromise<ServiceRequest | null>;

  // ---- Status History ----
  createStatusHistory(
    data: Omit<StatusHistory, 'id'>,
  ): MaybePromise<StatusHistory>;
  findStatusHistoryByRequestId(requestId: number): MaybePromise<StatusHistory[]>;

  // ---- Feedback ----
  createFeedback(data: Omit<Feedback, 'id'>): MaybePromise<Feedback>;
  findFeedbackByRequestId(requestId: number): MaybePromise<Feedback | null>;
  findFeedbackByTechnicianId(technicianId: number): MaybePromise<Feedback[]>;
  findAllFeedback(): MaybePromise<Feedback[]>;

  // ---- Assignment Records ----
  createAssignmentRecord(
    data: Omit<AssignmentRecord, 'id'>,
  ): MaybePromise<AssignmentRecord>;
  findAssignmentsByRequestId(
    requestId: number,
  ): MaybePromise<AssignmentRecord[]>;

  // ---- Transactions ----
  /**
   * Executes an operation atomically. Store implementations may use
   * synchronous or asynchronous queries, but transaction work is always async.
   */
  runInTransaction<T>(fn: () => Promise<T> | T): Promise<T>;

  // ---- Utility ----
  /** Wipe all data and reset ID counters. Used by seed command. */
  clear(): MaybePromise<void>;
}
