import {
  Inject,
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { RequestPriority, RequestStatus, UserRole } from '../shared/enums';
import { Category, SafeUser, ServiceRequest } from '../shared/models';
import { AuthorizationService } from '../auth';
import { CreateRequestDto } from './dto/create-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { QueryRequestsDto } from './dto/query-requests.dto';
import {
  PaginatedRequestsResponse,
  RequestDetailResponse,
} from './dto/request-response.dto';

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

    return {
      ...request,
      category,
      history,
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
}
