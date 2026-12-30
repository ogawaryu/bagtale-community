import type { Knex } from 'knex';

/**
 * Moderation, done in platform's backoffice after the fact (publishing never waits for it);
 * the adventurer never sees any of it.
 * - `contentUpdatedAt`: the last change to what the story shows (title, slides, photos). A story
 *   is waiting for moderation while `moderatedAt` is null or older than it.
 * - `moderatedAt`/`moderatedBy`: the last review, and the admin's e-mail.
 * - `hiddenAt`/`hiddenReason`: a rejected story. It leaves every public place (its link, the
 *   community, the author's page, link previews); only its author still sees it.
 * - `story_reports`: "Denunciar" on a published story, once per person (`reporter`: `user:<id>`
 *   or a hash of address and browser), until a review resolves it.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stories', (table) => {
    table
      .timestamp('contentUpdatedAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.timestamp('moderatedAt', { useTz: true });
    table.string('moderatedBy', 254);
    table.timestamp('hiddenAt', { useTz: true });
    table.string('hiddenReason', 300);
  });
  await knex.schema.createTable('story_reports', (table) => {
    table.string('id', 64).primary();
    table
      .string('storyId', 64)
      .notNullable()
      .references('id')
      .inTable('stories')
      .onDelete('CASCADE');
    table.string('reporter', 60).notNullable();
    table.string('reason', 20).notNullable();
    table.string('message', 500);
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.timestamp('resolvedAt', { useTz: true });
    table.unique(['storyId', 'reporter']);
  });
  await knex.raw(
    `ALTER TABLE "story_reports" ADD CONSTRAINT "story_reports_reason_check"
       CHECK ("reason" IN ('offensive', 'sexual', 'violence', 'spam', 'privacy', 'copyright', 'other'))`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('story_reports');
  await knex.schema.alterTable('stories', (table) => {
    table.dropColumn('contentUpdatedAt');
    table.dropColumn('moderatedAt');
    table.dropColumn('moderatedBy');
    table.dropColumn('hiddenAt');
    table.dropColumn('hiddenReason');
  });
}
