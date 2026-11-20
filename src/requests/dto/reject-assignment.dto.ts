import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';

export class RejectAssignmentDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Reason must be a string' })
  @Length(5, 500, { message: 'Reason must be between 5 and 500 characters' })
  reason?: string;
}
