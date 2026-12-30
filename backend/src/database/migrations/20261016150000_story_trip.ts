import type { Knex } from 'knex';

/**
 * What the adventurer told about the trip when starting the story (destination, main experience,
 * what makes it special): the story's title comes from it, and it's context for every slide the
 * assistant writes. Null for stories made before.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.jsonb('trip');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.dropColumn('trip');
  });
}
