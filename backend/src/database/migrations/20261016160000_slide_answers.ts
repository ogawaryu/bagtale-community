import type { Knex } from 'knex';

/**
 * A slide's "Gerar com IA" now asks two questions (the experience at that point and what makes it
 * special, up to 120 characters) instead of three; the old answers carry over as well as they fit.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    UPDATE "slides" SET "answers" = jsonb_build_object(
      'experience', left(coalesce(nullif("answers"->>'moment', ''), "answers"->>'felt', ''), 120),
      'special', left(coalesce("answers"->>'liked', ''), 120)
    )`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    UPDATE "slides" SET "answers" = jsonb_build_object(
      'felt', '',
      'liked', left(coalesce("answers"->>'special', ''), 100),
      'moment', left(coalesce("answers"->>'experience', ''), 100)
    )`);
}
