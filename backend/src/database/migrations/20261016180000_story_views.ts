import type { Knex } from 'knex';

/**
 * How many people watched each published story: one `story_views` row per person and story
 * (a signed-in adventurer by id, anyone else by a hash of address and browser), and the count
 * kept on the story for the lists.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table.integer('views').notNullable().defaultTo(0);
  });
  await knex.schema.createTable('story_views', (table) => {
    table
      .string('storyId', 64)
      .notNullable()
      .references('id')
      .inTable('stories')
      .onDelete('CASCADE');
    table.string('viewer', 80).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.primary(['storyId', 'viewer']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('story_views');
  await knex.schema.alterTable('stories', (table) => {
    table.dropColumn('views');
  });
}
