import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class AssignTechnicianDto {
  @Type(() => Number)
  @IsInt({ message: 'Technician ID must be an integer' })
  @IsPositive({ message: 'Technician ID must be a positive integer' })
  technicianId!: number;
}
