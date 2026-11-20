import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class ResolveRequestDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Resolution note must be a string' })
  @IsNotEmpty({ message: 'Resolution note cannot be empty or whitespace only' })
  @Length(20, 1000, {
    message: 'Resolution note must be between 20 and 1000 characters',
  })
  resolutionNote!: string;
}
