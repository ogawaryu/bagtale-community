import type { Knex } from 'knex';

/**
 * Photos per slide by plan (storage costs money, and photos are what PRO is worth most for):
 * Free 1, PRO 3; roots change them in the backoffice, up to PHOTOS_PER_SLIDE (storage/photo.ts).
 * Photos already over the limit stay: it only caps adding new ones.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxPhotosPerSlide');
  });
  await knex('plans').where({ id: 'free' }).update({ maxPhotosPerSlide: 1 });
  await knex('plans')
    .whereNull('maxPhotosPerSlide')
    .update({ maxPhotosPerSlide: 3 });
  await knex.schema.alterTable('plans', (table) => {
    table.integer('maxPhotosPerSlide').notNullable().alter();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('plans', (table) => {
    table.dropColumn('maxPhotosPerSlide');
  });
}
