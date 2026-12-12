import {
  Inject,
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { FIXFLOW_STORE, IFixFlowStore } from '../storage';
import { Category } from '../shared/models';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: IFixFlowStore,
  ) {}

  /**
   * Returns all active categories for authenticated users.
   */
  async findAllActive(): Promise<Category[]> {
    return (await this.store.findAllCategories()).filter((c) => c.isActive);
  }

  /**
   * Returns all categories (active and inactive) for internal lookups.
   */
  async findAll(): Promise<Category[]> {
    return this.store.findAllCategories();
  }

  /**
   * Retrieves category by ID. Throws 404 if not found.
   */
  async findById(id: number): Promise<Category> {
    const category = await this.store.findCategoryById(id);
    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }
    return category;
  }

  /**
   * Creates a new category. Only dispatcher.
   * Rejects duplicate names (case-insensitive) with 409 Conflict.
   */
  async create(dto: CreateCategoryDto): Promise<Category> {
    const normalizedName = dto.name.trim().toLowerCase();

    return this.store.runInTransaction(async () => {
      const allCategories = await this.store.findAllCategories();
      const duplicate = allCategories.find(
        (c) => c.name.trim().toLowerCase() === normalizedName,
      );

      if (duplicate) {
        throw new ConflictException(
          `Category with name "${dto.name}" already exists`,
        );
      }

      const category = await this.store.createCategory({
        name: dto.name.trim(),
        description: dto.description.trim(),
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      });

      return category;
    });
  }

  /**
   * Updates an existing category. Only dispatcher.
   */
  async update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    if (!dto || Object.keys(dto).length === 0) {
      throw new BadRequestException('Update body cannot be empty');
    }

    return this.store.runInTransaction(async () => {
      const existing = await this.store.findCategoryById(id);
      if (!existing) {
        throw new NotFoundException(`Category with ID ${id} not found`);
      }

      if (dto.name !== undefined) {
        const normalizedName = dto.name.trim().toLowerCase();
        const allCategories = await this.store.findAllCategories();
        const duplicate = allCategories.find(
          (c) =>
            c.id !== id && c.name.trim().toLowerCase() === normalizedName,
        );

        if (duplicate) {
          throw new ConflictException(
            `Category with name "${dto.name}" already exists`,
          );
        }
      }

      const updateData: Partial<Omit<Category, 'id'>> = {};
      if (dto.name !== undefined) updateData.name = dto.name.trim();
      if (dto.description !== undefined)
        updateData.description = dto.description.trim();
      if (dto.isActive !== undefined) updateData.isActive = dto.isActive;

      const updated = await this.store.updateCategory(id, updateData);
      if (!updated) {
        throw new NotFoundException(`Category with ID ${id} not found`);
      }

      return updated;
    });
  }

  /**
   * Soft-deactivates a category.
   * Historical requests are preserved and reference integrity is maintained.
   */
  async deactivate(id: number): Promise<Category> {
    return this.store.runInTransaction(async () => {
      const existing = await this.store.findCategoryById(id);
      if (!existing) {
        throw new NotFoundException(`Category with ID ${id} not found`);
      }

      const updated = await this.store.updateCategory(id, { isActive: false });
      if (!updated) {
        throw new NotFoundException(`Category with ID ${id} not found`);
      }

      return updated;
    });
  }
}
