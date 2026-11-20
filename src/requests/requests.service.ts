import {
  Inject,
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { RequestPriority, RequestStatus, UserRole } from '../shared/enums';
import { Category, Feedback, SafeUser, ServiceRequest } from '../shared/models';
import { AuthorizationService } from '../auth';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { QueryRequestsDto } from './dto/query-requests.dto';
import { AssignTechnicianDto } from './dto/assign-technician.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { ReopenRequestDto } from './dto/reopen-request.dto';
import { RejectAssignmentDto } from './dto/reject-assignment.dto';
import { SubmitFeedbackDto } from './dto/submit-feedback.dto';
import {
  PaginatedRequestsResponse,
  RequestDetailResponse,
} from './dto/request-response.dto';
import { StatusHistory } from '../shared/models';

@Injectable()
export class RequestsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
    private readonly authzService: AuthorizationService,
  ) {}

  /**
   * Creates a service request.
   * Only authenticated REQUESTER.
   * Enforces max 5 active requests per requester limit atomically.
   */
  async create(
    user: SafeUser,
    dto: CreateRequestDto,
  ): Promise<RequestDetailResponse> {
    // 1. Verify category exists and is active
    const category = this.store.findCategoryById(dto.categoryId);
    if (!category || !category.isActive) {
      throw new BadRequestException(
        `Category with ID ${dto.categoryId} is invalid or inactive`,
      );
    }

    return this.store.runInTransaction(async () => {
      // 2. Enforce active requests limit (max 5 active requests per requester)
      // Active means any status other than CLOSED or CANCELLED
      const allUserRequests = this.store
        .findAllServiceRequests()
        .filter((r) => r.requesterId === user.id);

      const activeCount = allUserRequests.filter(
        (r) =>
          r.status !== RequestStatus.CLOSED &&
          r.status !== RequestStatus.CANCELLED,
      ).length;

      if (activeCount >= 5) {
        throw new ConflictException(
          'Active request limit reached (maximum 5 active requests allowed)',
        );
      }

      // 3. Create the service request record
      const now = new Date();
      const newRequest = this.store.createServiceRequest({
        requesterId: user.id,
        title: dto.title.trim(),
        description: dto.description.trim(),
        categoryId: dto.categoryId,
        building: dto.building.trim(),
        room: dto.room.trim(),
        priority: dto.priority,
        status: RequestStatus.OPEN,
        assignedTechnicianId: null,
        resolvedByTechnicianId: null,
        createdAt: now,
        updatedAt: now,
      });

      // 4. Initialize status audit history
      const historyEntry = this.store.createStatusHistory({
        requestId: newRequest.id,
        oldStatus: null,
        newStatus: RequestStatus.OPEN,
        actorId: user.id,
        note: 'Request created',
        createdAt: now,
      });

      return {
        ...newRequest,
        category,
        history: [historyEntry],
      };
    });
  }

  /**
   * Lists requests with search, filters, pagination, and role-based visibility.
   * REQUESTER: own requests only
   * TECHNICIAN: assigned requests only
   * DISPATCHER: all requests
   */
  findAll(
    user: SafeUser,
    query: QueryRequestsDto,
  ): PaginatedRequestsResponse {
    let requests = this.store.findAllServiceRequests();

    // 1. Apply role-based scoping first
    if (user.role === UserRole.REQUESTER) {
      requests = requests.filter((r) => r.requesterId === user.id);
    } else if (user.role === UserRole.TECHNICIAN) {
      requests = requests.filter((r) => r.assignedTechnicianId === user.id);
    } else if (user.role === UserRole.DISPATCHER) {
      // Dispatcher sees all requests
    } else {
      requests = [];
    }

    // 2. Apply filters together
    if (query.status) {
      requests = requests.filter((r) => r.status === query.status);
    }
    if (query.priority) {
      requests = requests.filter((r) => r.priority === query.priority);
    }
    if (query.categoryId) {
      requests = requests.filter((r) => r.categoryId === query.categoryId);
    }
    if (query.building) {
      const bTerm = query.building.trim().toLowerCase();
      requests = requests.filter(
        (r) => r.building.toLowerCase() === bTerm,
      );
    }
    if (query.search) {
      const sTerm = query.search.trim().toLowerCase();
      requests = requests.filter((r) =>
        r.title.toLowerCase().includes(sTerm),
      );
    }

    // 3. Total count before pagination
    const total = requests.length;

    // 4. Sort newest first (using ID tie-breaker)
    requests.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return timeDiff !== 0 ? timeDiff : b.id - a.id;
    });

    // 5. Paginate
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;
    const pagedItems = requests.slice(skip, skip + limit);
    const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

    // 6. Enrich with category details
    const items: RequestDetailResponse[] = pagedItems.map((r) => ({
      ...r,
      category: this.store.findCategoryById(r.categoryId),
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Retrieves single request details including category and status history.
   * Throws 404 if not found; 403 if unauthorized.
   */
  findOne(user: SafeUser, id: number): RequestDetailResponse {
    const request = this.store.findServiceRequestById(id);
    if (!request) {
      throw new NotFoundException(`Service request with ID ${id} not found`);
    }

    // Enforce role-based record ownership & assignment
    this.authzService.assertRequestAccess(user, request);

    const category = this.store.findCategoryById(request.categoryId);
    const history = this.store.findStatusHistoryByRequestId(request.id);
    const assignments = this.store.findAssignmentsByRequestId(request.id);

    return {
      ...request,
      category,
      history,
      assignments,
    };
  }

  /**
   * Edits an existing request.
   * Only owning requester can edit.
   * Only permitted while status is OPEN.
   */
  async update(
    user: SafeUser,
    id: number,
    dto: UpdateRequestDto,
  ): Promise<RequestDetailResponse> {
    if (!dto || Object.keys(dto).length === 0) {
      throw new BadRequestException('Update body cannot be empty');
    }

    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      // Check ownership (403 if not owner)
      this.authzService.assertRequestOwnership(user, request);

      // Check status (409 Conflict if not OPEN)
      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(
          `Request cannot be edited in ${request.status} status (only OPEN requests can be edited)`,
        );
      }

      // Validate new category if changing
      let category: Category | null = null;
      if (dto.categoryId !== undefined) {
        category = this.store.findCategoryById(dto.categoryId);
        if (!category || !category.isActive) {
          throw new BadRequestException(
            `Category with ID ${dto.categoryId} is invalid or inactive`,
          );
        }
      } else {
        category = this.store.findCategoryById(request.categoryId);
      }

      const updateData: Partial<Omit<ServiceRequest, 'id'>> = {
        updatedAt: new Date(),
      };
      if (dto.title !== undefined) updateData.title = dto.title.trim();
      if (dto.description !== undefined)
        updateData.description = dto.description.trim();
      if (dto.categoryId !== undefined) updateData.categoryId = dto.categoryId;
      if (dto.building !== undefined) updateData.building = dto.building.trim();
      if (dto.room !== undefined) updateData.room = dto.room.trim();
      if (dto.priority !== undefined) updateData.priority = dto.priority;

      const updated = this.store.updateServiceRequest(id, updateData);
      if (!updated) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated,
        category,
        history,
      };
    });
  }

  /**
   * Cancels a service request.
   * Only owning requester can cancel.
   * Only permitted while status is OPEN.
   */
  async cancel(user: SafeUser, id: number): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      // Check ownership (403 if not owner)
      this.authzService.assertRequestOwnership(user, request);

      // Check status (409 Conflict if not OPEN)
      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(
          `Only OPEN requests can be cancelled (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        status: RequestStatus.CANCELLED,
        updatedAt: now,
      });

      if (!updated) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      // Record status transition in audit history
      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.OPEN,
        newStatus: RequestStatus.CANCELLED,
        actorId: user.id,
        note: 'Request cancelled by requester',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated,
        category,
        history,
      };
    });
  }

  /**
   * Returns current active workload count for a technician.
   * Workload = number of requests with status ASSIGNED or IN_PROGRESS.
   */
  getTechnicianWorkload(technicianId: number): number {
    return this.store
      .findAllServiceRequests()
      .filter(
        (r) =>
          r.assignedTechnicianId === technicianId &&
          (r.status === RequestStatus.ASSIGNED ||
            r.status === RequestStatus.IN_PROGRESS),
      ).length;
  }

  /**
   * Assigns an OPEN request to an eligible technician.
   * Only DISPATCHER role.
   * Enforces technician capacity limit (max 3 active jobs) atomically.
   */
  async assign(
    user: SafeUser,
    id: number,
    dto: AssignTechnicianDto,
  ): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(
          `Only OPEN requests can be assigned (current status: ${request.status})`,
        );
      }

      const technician = this.store.findUserById(dto.technicianId);
      if (!technician) {
        throw new NotFoundException(
          `Technician with ID ${dto.technicianId} not found`,
        );
      }

      if (technician.role !== UserRole.TECHNICIAN) {
        throw new BadRequestException('Selected user is not a technician');
      }

      if (!technician.supportedCategoryIds.includes(request.categoryId)) {
        throw new BadRequestException(
          `Technician does not support request category ID ${request.categoryId}`,
        );
      }

      const activeWorkload = this.getTechnicianWorkload(technician.id);
      if (activeWorkload >= 3) {
        throw new ConflictException(
          'Technician has reached maximum active capacity (3 active jobs)',
        );
      }

      const now = new Date();
      this.store.createAssignmentRecord({
        requestId: id,
        technicianId: technician.id,
        assignedById: user.id,
        assignedAt: now,
      });

      const updated = this.store.updateServiceRequest(id, {
        assignedTechnicianId: technician.id,
        status: RequestStatus.ASSIGNED,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.OPEN,
        newStatus: RequestStatus.ASSIGNED,
        actorId: user.id,
        note: 'Assigned to technician',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Technician accepts assignment.
   * Only assigned TECHNICIAN.
   */
  async accept(user: SafeUser, id: number): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertAssignedTechnician(user, request);

      if (request.status !== RequestStatus.ASSIGNED) {
        throw new ConflictException(
          `Only ASSIGNED requests can be accepted (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.ASSIGNED,
        newStatus: RequestStatus.ASSIGNED,
        actorId: user.id,
        note: 'Assignment accepted by technician',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Technician rejects assignment.
   * Reverts request to OPEN and releases technician capacity.
   */
  async reject(
    user: SafeUser,
    id: number,
    dto?: RejectAssignmentDto,
  ): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertAssignedTechnician(user, request);

      if (request.status !== RequestStatus.ASSIGNED) {
        throw new ConflictException(
          `Only ASSIGNED requests can be rejected (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        assignedTechnicianId: null,
        status: RequestStatus.OPEN,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.ASSIGNED,
        newStatus: RequestStatus.OPEN,
        actorId: user.id,
        note: dto?.reason?.trim() || 'Assignment rejected by technician',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Starts work on assigned request.
   * ASSIGNED -> IN_PROGRESS.
   * Only assigned TECHNICIAN.
   */
  async start(user: SafeUser, id: number): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertAssignedTechnician(user, request);

      if (request.status !== RequestStatus.ASSIGNED) {
        throw new ConflictException(
          `Only ASSIGNED requests can be started (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        status: RequestStatus.IN_PROGRESS,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.ASSIGNED,
        newStatus: RequestStatus.IN_PROGRESS,
        actorId: user.id,
        note: 'Work started by technician',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Completes work and resolves request.
   * IN_PROGRESS -> RESOLVED.
   * Requires resolution note of 20-1000 characters.
   * Releases technician capacity. Preserves resolvedByTechnicianId.
   */
  async resolve(
    user: SafeUser,
    id: number,
    dto: ResolveRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertAssignedTechnician(user, request);

      if (request.status !== RequestStatus.IN_PROGRESS) {
        throw new ConflictException(
          `Only IN_PROGRESS requests can be resolved (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        status: RequestStatus.RESOLVED,
        resolvedByTechnicianId: user.id,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.IN_PROGRESS,
        newStatus: RequestStatus.RESOLVED,
        actorId: user.id,
        note: dto.resolutionNote.trim(),
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Confirms completion and closes request.
   * RESOLVED -> CLOSED.
   * Only owning REQUESTER.
   */
  async close(user: SafeUser, id: number): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertRequestOwnership(user, request);

      if (request.status !== RequestStatus.RESOLVED) {
        throw new ConflictException(
          `Only RESOLVED requests can be closed (current status: ${request.status})`,
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        status: RequestStatus.CLOSED,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.RESOLVED,
        newStatus: RequestStatus.CLOSED,
        actorId: user.id,
        note: 'Completion confirmed by requester',
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Reopens a resolved request with reason (10-500 characters).
   * RESOLVED -> OPEN. Clears assignment.
   * Enforces owner's active request limit (max 5).
   */
  async reopen(
    user: SafeUser,
    id: number,
    dto: ReopenRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      this.authzService.assertRequestOwnership(user, request);

      if (request.status !== RequestStatus.RESOLVED) {
        throw new ConflictException(
          `Only RESOLVED requests can be reopened (current status: ${request.status})`,
        );
      }

      // Check active request limit for owner
      const activeOtherCount = this.store
        .findAllServiceRequests()
        .filter(
          (r) =>
            r.requesterId === user.id &&
            r.id !== id &&
            r.status !== RequestStatus.CLOSED &&
            r.status !== RequestStatus.CANCELLED,
        ).length;

      if (activeOtherCount >= 5) {
        throw new ConflictException(
          'Active request limit reached (maximum 5 active requests allowed)',
        );
      }

      const now = new Date();
      const updated = this.store.updateServiceRequest(id, {
        status: RequestStatus.OPEN,
        assignedTechnicianId: null,
        updatedAt: now,
      });

      this.store.createStatusHistory({
        requestId: id,
        oldStatus: RequestStatus.RESOLVED,
        newStatus: RequestStatus.OPEN,
        actorId: user.id,
        note: dto.reason.trim(),
        createdAt: now,
      });

      const category = this.store.findCategoryById(updated!.categoryId);
      const history = this.store.findStatusHistoryByRequestId(id);

      return {
        ...updated!,
        category,
        history,
      };
    });
  }

  /**
   * Returns chronological status history for a request.
   * Enforces access control (Dispatcher sees all, Requester sees own, Technician sees assigned).
   */
  getHistory(user: SafeUser, id: number): StatusHistory[] {
    const request = this.store.findServiceRequestById(id);
    if (!request) {
      throw new NotFoundException(`Service request with ID ${id} not found`);
    }

    this.authzService.assertRequestAccess(user, request);

    return this.store.findStatusHistoryByRequestId(id);
  }

  /**
   * Submits feedback for a CLOSED service request.
   * Only the owning REQUESTER can submit feedback.
   * Associated with the technician who successfully resolved the request.
   */
  async submitFeedback(
    user: SafeUser,
    id: number,
    dto: SubmitFeedbackDto,
  ): Promise<Feedback> {
    return this.store.runInTransaction(async () => {
      const request = this.store.findServiceRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request with ID ${id} not found`);
      }

      // 1. Only owning requester
      if (user.role !== UserRole.REQUESTER || request.requesterId !== user.id) {
        throw new ForbiddenException(
          'Only the owning requester can submit feedback for this request',
        );
      }

      // 2. Request must be in CLOSED status
      if (request.status !== RequestStatus.CLOSED) {
        throw new ConflictException(
          `Feedback can only be submitted for CLOSED requests (current status: ${request.status})`,
        );
      }

      // 3. Prevent duplicate feedback
      const existing = this.store.findFeedbackByRequestId(id);
      if (existing) {
        throw new ConflictException(
          `Feedback has already been submitted for request ${id}`,
        );
      }

      // 4. Verify successful technician
      const techId = request.resolvedByTechnicianId;
      if (!techId) {
        throw new BadRequestException(
          'Request does not have a recorded resolving technician',
        );
      }

      // 5. Store feedback atomically
      const feedback = this.store.createFeedback({
        requestId: id,
        requesterId: user.id,
        technicianId: techId,
        rating: dto.rating,
        comment: dto.comment ? dto.comment.trim() : null,
        createdAt: new Date(),
      });

      return feedback;
    });
  }

  /**
   * Retrieves feedback for a service request.
   * Enforces role-based visibility:
   * - Dispatcher: can view any feedback.
   * - Requester: can view feedback for their own requests only.
   * - Technician: can view feedback for requests they were assigned to or resolved.
   */
  getFeedback(user: SafeUser, id: number): Feedback {
    const request = this.store.findServiceRequestById(id);
    if (!request) {
      throw new NotFoundException(`Service request with ID ${id} not found`);
    }

    if (user.role === UserRole.DISPATCHER) {
      // Allowed
    } else if (user.role === UserRole.REQUESTER) {
      if (request.requesterId !== user.id) {
        throw new ForbiddenException(
          "You are not authorized to view feedback for another user's request",
        );
      }
    } else if (user.role === UserRole.TECHNICIAN) {
      if (
        request.assignedTechnicianId !== user.id &&
        request.resolvedByTechnicianId !== user.id
      ) {
        throw new ForbiddenException(
          'You are not authorized to view feedback for this request',
        );
      }
    }

    const feedback = this.store.findFeedbackByRequestId(id);
    if (!feedback) {
      throw new NotFoundException(`Feedback for request ${id} not found`);
    }

    return feedback;
  }
}
