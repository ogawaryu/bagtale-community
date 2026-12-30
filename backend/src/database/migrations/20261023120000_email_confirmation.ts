import type { Knex } from 'knex';

/**
 * E-mail confirmation and account status: `emailVerifiedAt` (null until the link is opened; the
 * accounts that already existed count as confirmed) and `disabledAt` (set by the backoffice).
 * `email_tokens` keeps the confirmation and password reset links, hashed, one use each.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.timestamp('emailVerifiedAt', { useTz: true });
    table.timestamp('disabledAt', { useTz: true });
  });
  await knex('users').update({ emailVerifiedAt: knex.ref('createdAt') });
  await knex.schema.createTable('email_tokens', (table) => {
    // sha256 of the token in the link: the link itself is never stored.
    table.string('id', 64).primary();
    table
      .string('userId', 64)
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('kind', 16).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.timestamp('expiresAt', { useTz: true }).notNullable();
    table.timestamp('usedAt', { useTz: true });
    table.index(['userId', 'kind', 'createdAt'], 'IDX_email_tokens_user_kind');
  });
  await knex.raw(
    `ALTER TABLE email_tokens ADD CONSTRAINT "CHK_email_tokens_kind" CHECK (kind IN ('confirm', 'reset'))`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('email_tokens');
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('emailVerifiedAt');
    table.dropColumn('disabledAt');
  });
}
