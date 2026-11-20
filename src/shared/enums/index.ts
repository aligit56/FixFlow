// ============================================
// FixFlow - Domain Enums
// ============================================

/**
 * User roles in the FixFlow system.
 * - REQUESTER: Campus members who submit maintenance requests
 * - TECHNICIAN: Staff who perform repairs
 * - DISPATCHER: Administrators who manage assignments
 */
export enum UserRole {
  REQUESTER = 'REQUESTER',
  TECHNICIAN = 'TECHNICIAN',
  DISPATCHER = 'DISPATCHER',
}

/**
 * Status of a service request through its lifecycle.
 * Valid transitions:
 *   OPEN -> ASSIGNED (dispatcher assigns technician)
 *   OPEN -> CANCELLED (requester cancels)
 *   ASSIGNED -> IN_PROGRESS (technician starts work)
 *   IN_PROGRESS -> RESOLVED (technician completes work)
 *   RESOLVED -> CLOSED (requester confirms)
 *   RESOLVED -> OPEN (requester reopens)
 * CLOSED and CANCELLED are terminal states.
 */
export enum RequestStatus {
  OPEN = 'OPEN',
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

/**
 * Priority levels for service requests.
 */
export enum RequestPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}
