import type { Knex } from 'knex';

/** When the adventurer went through the "Como usar" tour, so it opens by itself only once. */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.timestamp('onboardedAt', { useTz: true });
  });
  // Who already has stories knows the way around.
  await knex.raw(
    `UPDATE "users" SET "onboardedAt" = now() WHERE EXISTS (SELECT 1 FROM "stories" WHERE "stories"."userId" = "users"."id")`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('onboardedAt');
  });
}
