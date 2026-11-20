// ============================================
// In-Memory Storage Provider
// ============================================
// This class implements IFixFlowStore using plain
// JavaScript arrays. Data lives only in memory and
// is lost when the process stops.
//
// Key safety features:
//   1. Snapshot isolation — every read returns a
//      deep clone so callers can't accidentally
//      corrupt the store.
//   2. Transaction support — beginTransaction()
//      snapshots all data. commit() keeps changes,
//      rollback() restores the snapshot.
//   3. Single-process mutex — only one transaction
//      at a time, so concurrent requests can't
//      both pass a capacity check and then both
//      write (the second one waits).
// ============================================

import { Injectable } from '@nestjs/common';
import { IFixFlowStore, ITransaction } from './store.interface';
import {
  User,
  Category,
  ServiceRequest,
  StatusHistory,
  Feedback,
  AssignmentRecord,
} from '../shared/models';

/** Deep-clone a value so mutations don't affect stored data. */
function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/**
 * An asynchronous mutex that serializes async transactional operations.
 */
class AsyncMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }

    return new Promise<() => void>((resolve) => {
      this.queue.push(() => {
        this.locked = true;
        resolve(() => this.release());
      });
    });
  }

  private release(): void {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next();
    } else {
      this.locked = false;
    }
  }
}

@Injectable()
export class InMemoryStore implements IFixFlowStore {
  private readonly mutex = new AsyncMutex();
  // ---- Internal storage arrays ----
  private users: User[] = [];
  private categories: Category[] = [];
  private serviceRequests: ServiceRequest[] = [];
  private statusHistories: StatusHistory[] = [];
  private feedbacks: Feedback[] = [];
  private assignmentRecords: AssignmentRecord[] = [];

  // ---- Auto-incrementing ID counters ----
  private nextUserId = 1;
  private nextCategoryId = 1;
  private nextRequestId = 1;
  private nextHistoryId = 1;
  private nextFeedbackId = 1;
  private nextAssignmentId = 1;

  // ---- Transaction state ----
  private transactionActive = false;
  private snapshot: {
    users: User[];
    categories: Category[];
    serviceRequests: ServiceRequest[];
    statusHistories: StatusHistory[];
    feedbacks: Feedback[];
    assignmentRecords: AssignmentRecord[];
    nextUserId: number;
    nextCategoryId: number;
    nextRequestId: number;
    nextHistoryId: number;
    nextFeedbackId: number;
    nextAssignmentId: number;
  } | null = null;

  // ========== Users ==========

  createUser(data: Omit<User, 'id'>): User {
    const user: User = { id: this.nextUserId++, ...deepClone(data) };
    this.users.push(user);
    return deepClone(user);
  }

  findUserById(id: number): User | null {
    const user = this.users.find((u) => u.id === id);
    return user ? deepClone(user) : null;
  }

  findUserByEmail(email: string): User | null {
    const normalizedEmail = email.toLowerCase().trim();
    const user = this.users.find(
      (u) => u.email.toLowerCase().trim() === normalizedEmail,
    );
    return user ? deepClone(user) : null;
  }

  findAllUsers(): User[] {
    return deepClone(this.users);
  }

  findUsersByRole(role: string): User[] {
    return deepClone(this.users.filter((u) => u.role === role));
  }

  // ========== Categories ==========

  createCategory(data: Omit<Category, 'id'>): Category {
    const category: Category = {
      id: this.nextCategoryId++,
      ...deepClone(data),
    };
    this.categories.push(category);
    return deepClone(category);
  }

  findCategoryById(id: number): Category | null {
    const cat = this.categories.find((c) => c.id === id);
    return cat ? deepClone(cat) : null;
  }

  findAllCategories(): Category[] {
    return deepClone(this.categories);
  }

  updateCategory(
    id: number,
    data: Partial<Omit<Category, 'id'>>,
  ): Category | null {
    const index = this.categories.findIndex((c) => c.id === id);
    if (index === -1) return null;
    this.categories[index] = { ...this.categories[index], ...deepClone(data) };
    return deepClone(this.categories[index]);
  }

  // ========== Service Requests ==========

  createServiceRequest(data: Omit<ServiceRequest, 'id'>): ServiceRequest {
    const request: ServiceRequest = {
      id: this.nextRequestId++,
      ...deepClone(data),
    };
    this.serviceRequests.push(request);
    return deepClone(request);
  }

  findServiceRequestById(id: number): ServiceRequest | null {
    const req = this.serviceRequests.find((r) => r.id === id);
    return req ? deepClone(req) : null;
  }

  findAllServiceRequests(): ServiceRequest[] {
    return deepClone(this.serviceRequests);
  }

  updateServiceRequest(
    id: number,
    data: Partial<Omit<ServiceRequest, 'id'>>,
  ): ServiceRequest | null {
    const index = this.serviceRequests.findIndex((r) => r.id === id);
    if (index === -1) return null;
    this.serviceRequests[index] = {
      ...this.serviceRequests[index],
      ...deepClone(data),
    };
    return deepClone(this.serviceRequests[index]);
  }

  // ========== Status History ==========

  createStatusHistory(data: Omit<StatusHistory, 'id'>): StatusHistory {
    const history: StatusHistory = {
      id: this.nextHistoryId++,
      ...deepClone(data),
    };
    this.statusHistories.push(history);
    return deepClone(history);
  }

  findStatusHistoryByRequestId(requestId: number): StatusHistory[] {
    return deepClone(
      this.statusHistories
        .filter((h) => h.requestId === requestId)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        ),
    );
  }

  // ========== Feedback ==========

  createFeedback(data: Omit<Feedback, 'id'>): Feedback {
    const feedback: Feedback = {
      id: this.nextFeedbackId++,
      ...deepClone(data),
    };
    this.feedbacks.push(feedback);
    return deepClone(feedback);
  }

  findFeedbackByRequestId(requestId: number): Feedback | null {
    const fb = this.feedbacks.find((f) => f.requestId === requestId);
    return fb ? deepClone(fb) : null;
  }

  findFeedbackByTechnicianId(technicianId: number): Feedback[] {
    return deepClone(
      this.feedbacks.filter((f) => f.technicianId === technicianId),
    );
  }

  findAllFeedback(): Feedback[] {
    return deepClone(this.feedbacks);
  }

  // ========== Assignment Records ==========

  createAssignmentRecord(
    data: Omit<AssignmentRecord, 'id'>,
  ): AssignmentRecord {
    const record: AssignmentRecord = {
      id: this.nextAssignmentId++,
      ...deepClone(data),
    };
    this.assignmentRecords.push(record);
    return deepClone(record);
  }

  findAssignmentsByRequestId(requestId: number): AssignmentRecord[] {
    return deepClone(
      this.assignmentRecords
        .filter((a) => a.requestId === requestId)
        .sort(
          (a, b) =>
            new Date(a.assignedAt).getTime() -
            new Date(b.assignedAt).getTime(),
        ),
    );
  }

  // ========== Transactions ==========

  beginTransaction(): ITransaction {
    if (this.transactionActive) {
      throw new Error(
        'A transaction is already active. Commit or rollback first.',
      );
    }

    this.transactionActive = true;

    // Snapshot all current data
    this.snapshot = {
      users: deepClone(this.users),
      categories: deepClone(this.categories),
      serviceRequests: deepClone(this.serviceRequests),
      statusHistories: deepClone(this.statusHistories),
      feedbacks: deepClone(this.feedbacks),
      assignmentRecords: deepClone(this.assignmentRecords),
      nextUserId: this.nextUserId,
      nextCategoryId: this.nextCategoryId,
      nextRequestId: this.nextRequestId,
      nextHistoryId: this.nextHistoryId,
      nextFeedbackId: this.nextFeedbackId,
      nextAssignmentId: this.nextAssignmentId,
    };

    const store = this;

    return {
      commit(): void {
        // Keep all changes, discard the snapshot
        store.snapshot = null;
        store.transactionActive = false;
      },
      rollback(): void {
        // Restore everything from the snapshot
        if (store.snapshot) {
          store.users = store.snapshot.users;
          store.categories = store.snapshot.categories;
          store.serviceRequests = store.snapshot.serviceRequests;
          store.statusHistories = store.snapshot.statusHistories;
          store.feedbacks = store.snapshot.feedbacks;
          store.assignmentRecords = store.snapshot.assignmentRecords;
          store.nextUserId = store.snapshot.nextUserId;
          store.nextCategoryId = store.snapshot.nextCategoryId;
          store.nextRequestId = store.snapshot.nextRequestId;
          store.nextHistoryId = store.snapshot.nextHistoryId;
          store.nextFeedbackId = store.snapshot.nextFeedbackId;
          store.nextAssignmentId = store.snapshot.nextAssignmentId;
          store.snapshot = null;
        }
        store.transactionActive = false;
      },
    };
  }

  async runInTransaction<T>(fn: () => Promise<T> | T): Promise<T> {
    const release = await this.mutex.acquire();
    const tx = this.beginTransaction();
    try {
      const result = await fn();
      tx.commit();
      return result;
    } catch (err) {
      tx.rollback();
      throw err;
    } finally {
      release();
    }
  }

  // ========== Utility ==========

  clear(): void {
    this.users = [];
    this.categories = [];
    this.serviceRequests = [];
    this.statusHistories = [];
    this.feedbacks = [];
    this.assignmentRecords = [];
    this.nextUserId = 1;
    this.nextCategoryId = 1;
    this.nextRequestId = 1;
    this.nextHistoryId = 1;
    this.nextFeedbackId = 1;
    this.nextAssignmentId = 1;
    this.snapshot = null;
    this.transactionActive = false;
  }
}
