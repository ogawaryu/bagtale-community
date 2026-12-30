import type { Knex } from 'knex';
import { uniqueUsername, usernameProblem } from '../../profiles/username.js';

/**
 * Pages move to `/p/<username>`, Instagram-like: every `profileSlug` that isn't a valid username
 * yet ("ryu-593a57") becomes one from the adventurer's name ("ryu", or "ryu48213" if taken).
 */
export async function up(knex: Knex): Promise<void> {
  const users: Array<{ id: string; name: string; profileSlug: string }> =
    await knex('users')
      .select('id', 'name', 'profileSlug')
      .orderBy('createdAt', 'asc');
  for (const user of users) {
    if (!usernameProblem(user.profileSlug)) continue;
    await knex('users')
      .where({ id: user.id })
      .update({ profileSlug: await uniqueUsername(knex, user.name) });
  }
}

/** Usernames are valid slugs too: nothing to undo. */
export async function down(): Promise<void> {}
