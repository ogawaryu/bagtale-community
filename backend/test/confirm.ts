import type { INestApplication } from '@nestjs/common';
import type request from 'supertest';
import { KNEX } from '../src/database/knex.js';

/**
 * Confirms the e-mail of the account a signup response created, as opening the link would: the
 * app answers 403 `email_unconfirmed` to everything else until then.
 */
export async function confirmSignup(
  app: INestApplication,
  signup: request.Response,
): Promise<void> {
  await app
    .get(KNEX)('users')
    .where({ id: signup.body.user.id as string })
    .update({ emailVerifiedAt: new Date() });
}
