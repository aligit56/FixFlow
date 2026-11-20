// ============================================
// Submit Feedback DTO
// ============================================
// Validates rating and optional comment submitted
// by the requester after a request is CLOSED.
// ============================================

import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SubmitFeedbackDto {
  /**
   * Satisfaction rating from 1 (lowest) to 5 (highest).
   * Must be an integer.
   */
  @IsInt({ message: 'Rating must be an integer between 1 and 5' })
  @Min(1, { message: 'Rating must be at least 1' })
  @Max(5, { message: 'Rating must not exceed 5' })
  rating: number;

  /**
   * Optional human-readable comment up to 500 characters.
   */
  @IsOptional()
  @IsString({ message: 'Comment must be a string' })
  @MaxLength(500, { message: 'Comment must not exceed 500 characters' })
  comment?: string;
}
