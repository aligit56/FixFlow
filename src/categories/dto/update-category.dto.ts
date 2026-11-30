import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { isDefined } from '../../shared/utils/validation.util';

export class UpdateCategoryDto {
  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Category name must be a string' })
  @IsNotEmpty({ message: 'Category name cannot be empty or whitespace only' })
  @Length(3, 50, { message: 'Category name must be between 3 and 50 characters' })
  name?: string;

  @ValidateIf(isDefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Category description must be a string' })
  @IsNotEmpty({
    message: 'Category description cannot be empty or whitespace only',
  })
  @Length(10, 300, {
    message: 'Category description must be between 10 and 300 characters',
  })
  description?: string;

  @ValidateIf(isDefined)
  @IsBoolean({ message: 'isActive must be a boolean' })
  isActive?: boolean;
}
