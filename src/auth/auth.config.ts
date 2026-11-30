import { ConfigService } from '@nestjs/config';

/**
 * Reads and validates the required JWT signing secret from environment configuration.
 * Throws a startup configuration error if JWT_SECRET is missing or blank.
 */
export function getRequiredJwtSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_SECRET');
  if (!secret || secret.trim().length === 0) {
    throw new Error(
      'JWT_SECRET environment variable is required and must be non-empty',
    );
  }
  return secret;
}
