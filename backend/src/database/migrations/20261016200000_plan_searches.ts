import type { Knex } from 'knex';

/**
 * Address searches a day (the map's city search and naming a new slide's place): each one costs
 * Mapbox calls, so plans cap them. Free 30, PRO 300; roots change them in the backoffice.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxSearchesPerDay');
  });
  await knex('plans').where({ id: 'free' }).update({ maxSearchesPerDay: 30 });
  await knex('plans').where({ id: 'pro' }).update({ maxSearchesPerDay: 300 });
  await knex('plans')
    .whereNull('maxSearchesPerDay')
    .update({ maxSearchesPerDay: 30 });
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxSearchesPerDay').notNullable().alter();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.dropColumn('maxSearchesPerDay');
  });
}
