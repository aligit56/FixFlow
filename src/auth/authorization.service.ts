import { Injectable, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../shared/enums';
import { SafeUser, ServiceRequest } from '../shared/models';

@Injectable()
export class AuthorizationService {
  /**
   * Asserts that the authenticated user has access to the given service request.
   * - DISPATCHER has access to all requests.
   * - REQUESTER only has access if they are the owner (requesterId matches).
   * - TECHNICIAN only has access if they are assigned to it (assignedTechnicianId matches).
   * Throws HTTP 403 Forbidden consistently if unauthorized.
   */
  assertRequestAccess(user: SafeUser, request: ServiceRequest): void {
    if (user.role === UserRole.DISPATCHER) {
      return;
    }

    if (user.role === UserRole.REQUESTER) {
      if (request.requesterId !== user.id) {
        throw new ForbiddenException(
          'Access denied: you do not own this service request',
        );
      }
      return;
    }

    if (user.role === UserRole.TECHNICIAN) {
      if (request.assignedTechnicianId !== user.id) {
        throw new ForbiddenException(
          'Access denied: you are not assigned to this service request',
        );
      }
      return;
    }

    throw new ForbiddenException('Access denied: insufficient permissions');
  }

  /**
   * Asserts that the user is the owning requester of the service request.
   */
  assertRequestOwnership(user: SafeUser, request: ServiceRequest): void {
    if (user.role !== UserRole.REQUESTER || request.requesterId !== user.id) {
      throw new ForbiddenException(
        'Access denied: you do not own this service request',
      );
    }
  }

  /**
   * Asserts that the user is the technician assigned to the service request.
   */
  assertAssignedTechnician(user: SafeUser, request: ServiceRequest): void {
    if (
      user.role !== UserRole.TECHNICIAN ||
      request.assignedTechnicianId !== user.id
    ) {
      throw new ForbiddenException(
        'Access denied: you are not assigned to this service request',
      );
    }
  }
}
