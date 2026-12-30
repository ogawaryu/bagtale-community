import type { Knex } from 'knex';

/**
 * What PRO adds over Free, besides its limits:
 * - `plans.maxAiPerMonth`: "Gerar com IA" uses a month (Brazil's month; null = no limit): Free 20,
 *   PRO unlimited. Counted in `ai_usage`, one row per user and month.
 * - `plans.branding`: stories by its adventurers carry "Feito com Bagtale" (player and link
 *   preview): Free yes, PRO no.
 * - Free goes from 15 to 10 slides per story (only creating new ones; longer stories stay editable).
 * - `plans.founderUntil`: paying this plan for the first time until then makes the adventurer an
 *   "Apoiador fundador" (`users.founderAt`), who keeps `users.founderPriceCents` for good. Set in
 *   the backoffice; billing (platform) writes both user columns.
 * - `stories.music`: the player's theme; the extra ones are for PRO authors.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxAiPerMonth');
    table.boolean('branding').notNullable().defaultTo(true);
    table.timestamp('founderUntil', { useTz: true });
  });
  await knex('plans')
    .where({ id: 'free' })
    .update({ maxAiPerMonth: 20, branding: true });
  await knex('plans')
    .where({ id: 'free', maxSlides: 15 })
    .update({ maxSlides: 10 });
  await knex('plans')
    .whereNot({ id: 'free' })
    .update({ maxAiPerMonth: null, branding: false });

  await knex.schema.alterTable('users', (table) => {
    table.timestamp('founderAt', { useTz: true });
    table.integer('founderPriceCents');
  });

  await knex.schema.createTable('ai_usage', (table) => {
    table
      .string('userId', 64)
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('month', 7).notNullable();
    table.integer('count').notNullable().defaultTo(0);
    table.primary(['userId', 'month']);
  });

  await knex.schema.alterTable('stories', (table) => {
    table.string('music', 20).notNullable().defaultTo('classic');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.dropColumn('music');
  });
  await knex.schema.dropTable('ai_usage');
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('founderAt');
    table.dropColumn('founderPriceCents');
  });
  await knex('plans')
    .where({ id: 'free', maxSlides: 10 })
    .update({ maxSlides: 15 });
  await knex.schema.alterTable('plans', (table) => {
    table.dropColumn('maxAiPerMonth');
    table.dropColumn('branding');
    table.dropColumn('founderUntil');
  });
}
