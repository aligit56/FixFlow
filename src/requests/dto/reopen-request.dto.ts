import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class ReopenRequestDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Reopening reason must be a string' })
  @IsNotEmpty({ message: 'Reopening reason cannot be empty or whitespace only' })
  @Length(10, 500, {
    message: 'Reopening reason must be between 10 and 500 characters',
  })
  reason!: string;
}
