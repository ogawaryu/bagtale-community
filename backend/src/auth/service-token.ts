import { UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * The /internal routes are the admin API: whoever runs the installation sends ADMIN_API_TOKEN as
 * `Authorization: Bearer <token>`. 401 otherwise, or when the token isn't set (the API is off).
 */
export function assertServiceToken(
  authorization: string | undefined,
  expected: string | undefined,
): void {
  const sent = authorization?.startsWith('Bearer ')
    ? authorization.slice(7)
    : undefined;
  if (!sent || !expected) throw new UnauthorizedException();
  // Hashes have the same length, so the comparison takes the same time whatever was sent.
  const hash = (text: string) => createHash('sha256').update(text).digest();
  if (!timingSafeEqual(hash(sent), hash(expected)))
    throw new UnauthorizedException();
}
