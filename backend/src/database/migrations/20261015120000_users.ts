import type { Knex } from 'knex';

/**
 * Everyone who signs in: adventurers write stories in the app, roots run the platform from the
 * backoffice. `color` and `hair` are the adventurer's 2D character look.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('users', (table) => {
    table.string('id', 64).primary();
    table.string('role', 16).notNullable();
    table.string('name', 60).notNullable();
    table
      .string('email', 254)
      .notNullable()
      .unique({ indexName: 'IDX_users_email' });
    table.string('passwordHash', 255).notNullable();
    table.integer('tokenVersion').notNullable().defaultTo(0);
    table.string('color', 16).notNullable();
    table.string('hair', 16).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
  });
  await knex.raw(
    `ALTER TABLE "users" ADD CONSTRAINT "CHK_users_role"
       CHECK ("role" IN ('root', 'adventurer'))`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('users');
}
