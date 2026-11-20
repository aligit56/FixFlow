import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { RequestsService } from './requests.service';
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
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../auth';
import { UserRole } from '../shared/enums';
import { Feedback, SafeUser, StatusHistory } from '../shared/models';

@Controller('requests')
@UseGuards(JwtAuthGuard)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  /**
   * Create service request. Only authenticated REQUESTER.
   */
  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: SafeUser,
    @Body() dto: CreateRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.create(user, dto);
  }

  /**
   * List requests with role-based scoping, search, filters, and pagination.
   */
  @Get()
  list(
    @CurrentUser() user: SafeUser,
    @Query() query: QueryRequestsDto,
  ): PaginatedRequestsResponse {
    return this.requestsService.findAll(user, query);
  }

  /**
   * Request details including category and status history.
   * Scoped to authorized roles and record owners/assigned technicians.
   */
  @Get(':id')
  findOne(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): RequestDetailResponse {
    return this.requestsService.findOne(user, id);
  }

  /**
   * Edit own OPEN request. Only owning REQUESTER.
   */
  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  async update(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.update(user, id, dto);
  }

  /**
   * Cancel own OPEN request via POST (Assignment route).
   */
  @Post(':id/cancel')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.OK)
  async cancelPost(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.cancel(user, id);
  }

  /**
   * Cancel own OPEN request via PATCH (Phase 3 prompt alternative).
   */
  @Patch(':id/cancel')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.OK)
  async cancelPatch(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.cancel(user, id);
  }

  /**
   * Assign an OPEN request to an eligible technician. Only DISPATCHER.
   */
  @Post(':id/assign')
  @UseGuards(RolesGuard)
  @Roles(UserRole.DISPATCHER)
  @HttpCode(HttpStatus.OK)
  async assign(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignTechnicianDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.assign(user, id, dto);
  }

  /**
   * Accept an assignment. Only assigned TECHNICIAN.
   */
  @Post(':id/accept')
  @UseGuards(RolesGuard)
  @Roles(UserRole.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  async accept(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.accept(user, id);
  }

  /**
   * Reject an assignment. Reverts to OPEN. Only assigned TECHNICIAN.
   */
  @Post(':id/reject')
  @UseGuards(RolesGuard)
  @Roles(UserRole.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  async reject(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectAssignmentDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.reject(user, id, dto);
  }

  /**
   * Start work on an assigned request. ASSIGNED -> IN_PROGRESS.
   * Only assigned TECHNICIAN.
   */
  @Post(':id/start')
  @UseGuards(RolesGuard)
  @Roles(UserRole.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  async start(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.start(user, id);
  }

  /**
   * Complete work and resolve request. IN_PROGRESS -> RESOLVED.
   * Only assigned TECHNICIAN.
   */
  @Post(':id/resolve')
  @UseGuards(RolesGuard)
  @Roles(UserRole.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  async resolve(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.resolve(user, id, dto);
  }

  /**
   * Confirm completion and close request. RESOLVED -> CLOSED.
   * Only owning REQUESTER.
   */
  @Post(':id/close')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.OK)
  async close(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.close(user, id);
  }

  /**
   * Reopen a resolved request with reason. RESOLVED -> OPEN.
   * Only owning REQUESTER.
   */
  @Post(':id/reopen')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.OK)
  async reopen(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReopenRequestDto,
  ): Promise<RequestDetailResponse> {
    return this.requestsService.reopen(user, id, dto);
  }

  /**
   * Retrieve chronological status history.
   * Scoped to Dispatcher, owner Requester, and assigned Technician.
   */
  @Get(':id/history')
  getHistory(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): StatusHistory[] {
    return this.requestsService.getHistory(user, id);
  }

  /**
   * Submit feedback for a CLOSED service request.
   * Only the owning REQUESTER.
   */
  @Post(':id/feedback')
  @UseGuards(RolesGuard)
  @Roles(UserRole.REQUESTER)
  @HttpCode(HttpStatus.CREATED)
  async submitFeedback(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitFeedbackDto,
  ): Promise<Feedback> {
    return this.requestsService.submitFeedback(user, id, dto);
  }

  /**
   * Retrieve feedback for a service request.
   * Scoped to Dispatcher, owner Requester, and assigned/resolving Technician.
   */
  @Get(':id/feedback')
  getFeedback(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseIntPipe) id: number,
  ): Feedback {
    return this.requestsService.getFeedback(user, id);
  }
}
