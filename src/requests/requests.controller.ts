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
import {
  PaginatedRequestsResponse,
  RequestDetailResponse,
} from './dto/request-response.dto';
import { JwtAuthGuard, RolesGuard, Roles, CurrentUser } from '../auth';
import { UserRole } from '../shared/enums';
import { SafeUser } from '../shared/models';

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
}
