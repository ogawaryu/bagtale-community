import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { uniqueUsername } from '../profiles/username.js';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import { KNEX } from '../database/knex.js';
import { DEFAULT_LOOK, USER_COLUMNS, type User } from '../users/user.js';
import { hashPassword } from './password.js';
import { TERMS_VERSION } from './terms.js';

/** Sign-ups allowed per address (and per email) in the window: enough for people, not for scripts. */
const MAX_SIGNUPS = 5;
const WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class SignupService {
  // In memory: one backend process; it resets on restart.
  private readonly attempts = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(@Inject(KNEX) private readonly db: Knex) {}

  /** Creates an adventurer's account. */
  async signup(
    input: { name: string; email: string; password: string },
    address: string,
  ): Promise<User> {
    const email = input.email.trim().toLowerCase();
    this.limit([`ip:${address}`, `email:${email}`]);
    return this.db.transaction(async (trx) => {
      if (await trx('users').where({ email }).first('id'))
        throw new ConflictException('Já existe uma conta com esse e-mail.');
      const [user]: User[] = await trx('users')
        .insert({
          id: randomUUID(),
          role: 'adventurer',
          name: input.name.trim(),
          email,
          passwordHash: await hashPassword(input.password),
          color: DEFAULT_LOOK.shirt,
          hair: DEFAULT_LOOK.hair,
          look: DEFAULT_LOOK,
          profileSlug: await uniqueUsername(trx, input.name),
          // The DTO only lets the current version through.
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
        })
        .returning([...USER_COLUMNS]);
      return user;
    });
  }

  private limit(keys: string[], now = Date.now()) {
    for (const key of keys) {
      const entry = this.attempts.get(key);
      const current =
        entry && entry.resetAt > now
          ? entry
          : { count: 0, resetAt: now + WINDOW_MS };
      if (current.count >= MAX_SIGNUPS)
        throw new HttpException(
          'Muitas contas criadas daqui. Tente de novo mais tarde.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      current.count += 1;
      this.attempts.set(key, current);
    }
  }
}
