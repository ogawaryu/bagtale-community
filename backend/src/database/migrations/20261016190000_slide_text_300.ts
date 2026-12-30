import type { Knex } from 'knex';

/** A slide's text is what the character says in one dialog box: at most 300 characters. */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(
    `UPDATE "slides" SET "text" = left("text", 300) WHERE length("text") > 300`,
  );
  await knex.schema.alterTable('slides', (table) => {
    table.string('text', 300).notNullable().alter();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('slides', (table) => {
    table.string('text', 600).notNullable().alter();
  });
}
