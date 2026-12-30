import type { Knex } from 'knex';

/**
 * How the player shows the story ("Visualização" in the editor): `explore`, the full map with the
 * floating dialog box, or `split`, the map and character on the left and the slide's content
 * (text, photos, every stop) on the right.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.string('layout', 20).notNullable().defaultTo('explore');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.dropColumn('layout');
  });
}
