import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { RequestPriority } from '../../shared/enums';
import { isDefined } from '../../shared/utils/validation.util';

export class UpdateRequestDto {
  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Title must be a string' })
  @IsNotEmpty({ message: 'Title cannot be empty or whitespace only' })
  @Length(5, 100, { message: 'Title must be between 5 and 100 characters' })
  title?: string;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Description must be a string' })
  @IsNotEmpty({ message: 'Description cannot be empty or whitespace only' })
  @Length(20, 1000, {
    message: 'Description must be between 20 and 1000 characters',
  })
  description?: string;

  @ValidateIf(isDefined)
  @IsInt({ message: 'Category ID must be an integer' })
  @IsPositive({ message: 'Category ID must be a positive integer' })
  categoryId?: number;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Building must be a string' })
  @IsNotEmpty({ message: 'Building cannot be empty or whitespace only' })
  @Length(2, 80, { message: 'Building must be between 2 and 80 characters' })
  building?: string;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Room must be a string' })
  @IsNotEmpty({ message: 'Room cannot be empty or whitespace only' })
  @Length(1, 30, { message: 'Room must be between 1 and 30 characters' })
  room?: string;

  @ValidateIf(isDefined)
  @IsEnum(RequestPriority, {
    message: 'Priority must be LOW, MEDIUM, or HIGH',
  })
  priority?: RequestPriority;
}
