import { User, SafeUser } from '../models';

/**
 * Strips passwordHash and sensitive fields from a user entity,
 * ensuring no credentials are ever returned by API controllers.
 */
export function sanitizeUser(user: User): SafeUser {
  const { passwordHash, ...safe } = user;
  return safe;
}
