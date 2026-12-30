import type { Knex } from 'knex';

/**
 * Up to three photos per slide, already compressed (WebP, within 500×500). The file lives in the
 * storage (a folder in development, Oracle Object Storage in production) under `key`.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('slide_photos', (table) => {
    table.uuid('id').primary();
    table
      .string('slideId', 64)
      .notNullable()
      .references('id')
      .inTable('slides')
      .onDelete('CASCADE');
    table.integer('position').notNullable();
    table.string('key', 200).notNullable().unique();
    table.integer('width').notNullable();
    table.integer('height').notNullable();
    table.integer('bytes').notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['slideId'], 'IDX_slide_photos_slide');
    table.unique(['slideId', 'position'], {
      indexName: 'UQ_slide_photos_position',
    });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('slide_photos');
}
