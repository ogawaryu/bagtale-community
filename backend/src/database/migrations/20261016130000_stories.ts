import type { Knex } from 'knex';

const DEFAULT_PANTS = '#1e293b';
const DEFAULT_SHOES = '#f8fafc';
const DEFAULT_LOOK = {
  body: 'man',
  shirt: '#38bdf8',
  hair: '#1c1917',
  pants: DEFAULT_PANTS,
  shoes: DEFAULT_SHOES,
  hat: 'none',
  accessory: 'none',
};

/** Plan limits, complete character looks, and the stories/slides that make an adventure. */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxStories');
    table.integer('maxSlides');
  });
  await knex('plans').where({ id: 'free' }).update({
    maxStories: 10,
    maxSlides: 15,
  });
  await knex('plans').where({ id: 'pro' }).update({
    priceCents: 499,
    maxStories: 200,
    maxSlides: 30,
  });
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxStories').notNullable().alter();
    table.integer('maxSlides').notNullable().alter();
  });

  await knex.schema.alterTable('users', (table) => {
    table.jsonb('look');
  });
  await knex.raw(
    `UPDATE "users"
       SET "look" = jsonb_build_object(
         'body', 'man',
         'shirt', "color",
         'hair', "hair",
         'pants', ?::text,
         'shoes', ?::text,
         'hat', 'none',
         'accessory', 'none'
       )`,
    [DEFAULT_PANTS, DEFAULT_SHOES],
  );
  await knex.schema.alterTable('users', (table) => {
    table
      .jsonb('look')
      .notNullable()
      .defaultTo(JSON.stringify(DEFAULT_LOOK))
      .alter();
  });

  await knex.schema.createTable('stories', (table) => {
    table.string('id', 64).primary();
    table
      .string('userId', 64)
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('title', 80).notNullable();
    table.string('slug', 120).unique();
    table.string('visibility', 16).notNullable().defaultTo('private');
    table.timestamp('publishedAt', { useTz: true });
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table
      .timestamp('updatedAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['userId'], 'IDX_stories_user');
  });
  await knex.raw(
    `ALTER TABLE "stories" ADD CONSTRAINT "CHK_stories_visibility"
       CHECK ("visibility" IN ('private', 'public'))`,
  );

  await knex.schema.createTable('slides', (table) => {
    table.string('id', 64).primary();
    table
      .string('storyId', 64)
      .notNullable()
      .references('id')
      .inTable('stories')
      .onDelete('CASCADE');
    table.integer('position').notNullable();
    table.string('title', 80).notNullable();
    table.string('place', 80);
    table.double('lng').notNullable();
    table.double('lat').notNullable();
    table.string('text', 600).notNullable();
    table.jsonb('answers').notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['storyId'], 'IDX_slides_story');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('slides');
  await knex.schema.dropTable('stories');
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('look');
  });
  await knex.schema.alterTable('plans', (table) => {
    table.dropColumns('maxStories', 'maxSlides');
  });
}
