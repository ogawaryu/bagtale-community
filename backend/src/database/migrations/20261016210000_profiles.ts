import type { Knex } from 'knex';

/**
 * Each adventurer's public page (`/viajante/<profileSlug>`): their public stories under a title
 * and a description only they can change. Existing adventurers get a link from their name.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.string('profileSlug', 120).unique();
    table.string('profileTitle', 60);
    table.string('profileBio', 300);
  });
  await knex.raw(`
    UPDATE "users" SET "profileSlug" =
      coalesce(nullif(trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''), 'viajante')
      || '-' || substr(md5(random()::text || "id"), 1, 6)
    WHERE "profileSlug" IS NULL`);
  await knex.schema.alterTable('users', (table) => {
    table.string('profileSlug', 120).notNullable().alter();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumns('profileSlug', 'profileTitle', 'profileBio');
  });
}
