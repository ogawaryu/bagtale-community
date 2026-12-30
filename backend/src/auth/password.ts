import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

/**
 * A strong password, for everyone who signs in (roots and adventurers): at least 7 characters,
 * with an uppercase and a lowercase letter, a digit and a symbol. Mirrored in
 * frontend/src/lib/password.ts: change them together.
 */
export const STRONG_PASSWORD =
  /^(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{N})(?=.*[^\p{L}\p{N}]).{7,}$/u;
export const MAX_PASSWORD_LENGTH = 128;
export const WEAK_PASSWORD_MESSAGE =
  'Use uma senha forte: ao menos 7 caracteres, com letra maiúscula, letra minúscula, número e símbolo.';

export function isStrongPassword(password: string): boolean {
  return (
    password.length <= MAX_PASSWORD_LENGTH && STRONG_PASSWORD.test(password)
  );
}

// scrypt ships with Node, so there's no native module to build. Parameters follow OWASP's minimum.
const PARAMS = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const KEY_LENGTH = 64;

function derive(
  password: string,
  salt: Buffer,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Stored as `scrypt$N$r$p$salt$key` so the parameters can change without breaking old hashes. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, PARAMS);
  return [
    'scrypt',
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString('base64'),
    key.toString('base64'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, n, r, p, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: PARAMS.maxmem,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
