/**
 * Rejects null and permissive query-string coercions (hex, scientific notation,
 * booleans, arrays, blank strings) by only parsing strict base-10 digit strings.
 */
export function toStrictQueryInt(value: unknown): unknown {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && /^[0-9]+$/.test(value)) {
    return Number(value);
  }
  return value;
}

/**
 * Helper for @ValidateIf so optional fields skip validation ONLY when undefined,
 * ensuring explicit null values are caught and rejected with HTTP 400.
 */
export const isDefined = (_obj: unknown, value: unknown): boolean =>
  value !== undefined;
