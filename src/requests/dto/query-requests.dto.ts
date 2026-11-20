import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { RequestPriority, RequestStatus } from '../../shared/enums';

export class QueryRequestsDto {
  @IsOptional()
  @IsEnum(RequestStatus, { message: 'Invalid status filter' })
  status?: RequestStatus;

  @IsOptional()
  @IsEnum(RequestPriority, { message: 'Invalid priority filter' })
  priority?: RequestPriority;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Category ID must be an integer' })
  @IsPositive({ message: 'Category ID must be a positive integer' })
  categoryId?: number;

  @IsOptional()
  @IsString({ message: 'Building filter must be a string' })
  building?: string;

  @IsOptional()
  @IsString({ message: 'Search term must be a string' })
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Page must be an integer' })
  @Min(1, { message: 'Page must be at least 1' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limit must be an integer' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit: number = 10;
}
