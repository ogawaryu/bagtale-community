import type { Knex } from 'knex';

/** A slide occupies exactly one position inside its story. */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('slides', (table) => {
    table.unique(['storyId', 'position'], {
      indexName: 'UQ_slides_story_position',
    });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('slides', (table) => {
    table.dropUnique(['storyId', 'position'], 'UQ_slides_story_position');
  });
}
