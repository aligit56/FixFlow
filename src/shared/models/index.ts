// ============================================
// FixFlow - Domain Models (Interfaces)
// ============================================
// These define the shape of data stored in memory.
// They are NOT DTOs (which validate HTTP input).
// ============================================

import { UserRole, RequestStatus, RequestPriority } from '../enums';

/**
 * A registered user in the system.
 */
export interface User {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  /** Category IDs a technician can handle. Empty for non-technicians. */
  supportedCategoryIds: number[];
  createdAt: Date;
}

/**
 * A sanitized user profile without sensitive fields (passwordHash).
 */
export interface SafeUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  supportedCategoryIds: number[];
  createdAt: Date;
}

/**
 * The payload embedded in signed JWT tokens.
 */
export interface JwtPayload {
  sub: number;
  email: string;
  role: UserRole;
}

/**
 * A maintenance service category (e.g., Electrical, Plumbing).
 */
export interface Category {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
}

/**
 * A maintenance service request submitted by a requester.
 */
export interface ServiceRequest {
  id: number;
  requesterId: number;
  title: string;
  description: string;
  categoryId: number;
  building: string;
  room: string;
  priority: RequestPriority;
  status: RequestStatus;
  assignedTechnicianId: number | null;
  /** The technician who completed the final successful repair. */
  resolvedByTechnicianId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * An audit log entry for a status change on a service request.
 */
export interface StatusHistory {
  id: number;
  requestId: number;
  oldStatus: RequestStatus | null; // null for the creation event
  newStatus: RequestStatus;
  actorId: number;
  note: string | null;
  createdAt: Date;
}

/**
 * Feedback submitted by a requester after a request is closed.
 */
export interface Feedback {
  id: number;
  requestId: number;
  requesterId: number;
  /** The technician who completed the final repair. */
  technicianId: number;
  rating: number; // 1-5
  comment: string | null;
  createdAt: Date;
}

/**
 * Record of a technician being assigned to a request.
 */
export interface AssignmentRecord {
  id: number;
  requestId: number;
  technicianId: number;
  assignedById: number;
  assignedAt: Date;
}
