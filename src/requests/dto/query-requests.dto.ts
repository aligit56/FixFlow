import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { RequestPriority, RequestStatus } from '../../shared/enums';
import { isDefined, toStrictQueryInt } from '../../shared/utils/validation.util';

export class QueryRequestsDto {
  @ValidateIf(isDefined)
  @IsEnum(RequestStatus, { message: 'Invalid status filter' })
  status?: RequestStatus;

  @ValidateIf(isDefined)
  @IsEnum(RequestPriority, { message: 'Invalid priority filter' })
  priority?: RequestPriority;

  @ValidateIf(isDefined)
  @Transform(({ value }) => toStrictQueryInt(value))
  @IsInt({ message: 'Category ID must be an integer' })
  @IsPositive({ message: 'Category ID must be a positive integer' })
  categoryId?: number;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Building filter must be a string' })
  @IsNotEmpty({ message: 'Building filter cannot be empty' })
  building?: string;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Search term must be a string' })
  @IsNotEmpty({ message: 'Search term cannot be empty' })
  search?: string;

  @ValidateIf(isDefined)
  @Transform(({ value }) => toStrictQueryInt(value))
  @IsInt({ message: 'Page must be an integer' })
  @Min(1, { message: 'Page must be at least 1' })
  page: number = 1;

  @ValidateIf(isDefined)
  @Transform(({ value }) => toStrictQueryInt(value))
  @IsInt({ message: 'Limit must be an integer' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit: number = 10;
}
