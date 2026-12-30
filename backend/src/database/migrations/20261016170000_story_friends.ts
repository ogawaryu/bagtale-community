import type { Knex } from 'knex';

/**
 * A third way to share a story: "friends", where its link opens only for people signed in to
 * Piper's Adventure (public opens for anyone, private for no one).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(
    `ALTER TABLE "stories" DROP CONSTRAINT "CHK_stories_visibility"`,
  );
  await knex.raw(
    `ALTER TABLE "stories" ADD CONSTRAINT "CHK_stories_visibility"
       CHECK ("visibility" IN ('private', 'friends', 'public'))`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex('stories')
    .where({ visibility: 'friends' })
    .update({ visibility: 'private' });
  await knex.raw(
    `ALTER TABLE "stories" DROP CONSTRAINT "CHK_stories_visibility"`,
  );
  await knex.raw(
    `ALTER TABLE "stories" ADD CONSTRAINT "CHK_stories_visibility"
       CHECK ("visibility" IN ('private', 'public'))`,
  );
}
