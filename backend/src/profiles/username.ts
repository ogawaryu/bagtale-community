import { randomInt } from 'node:crypto';
import type { Knex } from 'knex';

/**
 * The adventurer's username, their page's address (`/p/<username>`, stored as `users.profileSlug`),
 * like Instagram's: 3 to 30 lowercase letters, digits, dots and underscores, no dot at either end
 * nor two in a row. Mirrored in `frontend/src/lib/profile.ts`.
 */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
const PATTERN = /^(?!\.)(?!.*\.\.)[a-z0-9._]+(?<!\.)$/;

/** Words that are, or may become, the app's own addresses. */
const RESERVED = new Set([
  'p',
  'h',
  'admin',
  'api',
  'app',
  'bagtale',
  'suporte',
  'ajuda',
  'login',
  'signup',
  'checkout',
  'comunidade',
  'explorar',
  'configuracoes',
  'personagem',
  'historias',
  'viajante',
  'termos',
  'privacidade',
  'root',
]);

/** What's wrong with a username the person typed, or null when it can be used. */
export function usernameProblem(username: string): string | null {
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX)
    return `Use de ${USERNAME_MIN} a ${USERNAME_MAX} caracteres.`;
  if (!PATTERN.test(username))
    return 'Use só letras minúsculas, números, ponto e sublinhado (sem ponto no começo, no fim ou dois seguidos).';
  if (RESERVED.has(username)) return 'Esse nome é reservado. Escolha outro.';
  return null;
}

/** "Ryu Ogawa" → "ryu.ogawa": the name without accents, its words joined by dots. */
export function usernameFrom(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    // Room for the five digits a taken name gets.
    .slice(0, USERNAME_MAX - 5)
    .replace(/\.+$/, '');
  return base.length >= USERNAME_MIN
    ? base
    : `${base || 'viajante'}${base ? '.viajante' : ''}`.slice(
        0,
        USERNAME_MAX - 5,
      );
}

/** The name's username if it's free, else it with five digits ("ryu.ogawa48213"). */
export async function uniqueUsername(
  db: Knex | Knex.Transaction,
  name: string,
): Promise<string> {
  const base = usernameFrom(name);
  const taken = async (username: string) =>
    Boolean(await db('users').where({ profileSlug: username }).first('id'));
  if (!usernameProblem(base) && !(await taken(base))) return base;
  for (;;) {
    const candidate = `${base}${randomInt(10_000, 100_000)}`;
    if (!(await taken(candidate))) return candidate;
  }
}
