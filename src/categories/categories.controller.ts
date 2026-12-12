import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { JwtAuthGuard, RolesGuard, Roles } from '../auth';
import { UserRole } from '../shared/enums';
import { Category } from '../shared/models';

@Controller('categories')
@UseGuards(JwtAuthGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /**
   * List active categories. Available to any authenticated user.
   */
  @Get()
  listActive(): Promise<Category[]> {
    return this.categoriesService.findAllActive();
  }

  /**
   * Create category. Only DISPATCHER role.
   */
  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.DISPATCHER)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCategoryDto): Promise<Category> {
    return this.categoriesService.create(dto);
  }

  /**
   * Update category. Only DISPATCHER role.
   */
  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.DISPATCHER)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ): Promise<Category> {
    return this.categoriesService.update(id, dto);
  }

  /**
   * Soft-deactivate category. Only DISPATCHER role.
   */
  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.DISPATCHER)
  async deactivate(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<Category> {
    return this.categoriesService.deactivate(id);
  }
}
