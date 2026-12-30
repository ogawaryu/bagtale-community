import type { Knex } from 'knex';

/**
 * Open source: nothing is sold, so every account (`free`, the default) gets all there is. The
 * `plans` rows are now just limits, which whoever runs the installation can change by hand;
 * `payments` and the founder columns came from the hosted product and are gone.
 */
export async function up(knex: Knex): Promise<void> {
  await knex('plans').update({
    maxStories: 200,
    maxSlides: 30,
    maxSearchesPerDay: 300,
    maxPhotosPerSlide: 3,
    maxAiPerMonth: null,
    branding: false,
  });
  await knex.schema.dropTable('payments');
  await knex.schema.alterTable('plans', (table) => {
    table.dropColumn('priceCents');
    table.dropColumn('founderUntil');
  });
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('founderAt');
    table.dropColumn('founderPriceCents');
  });
}

/** One way: the payments aren't kept. */
export function down(): Promise<void> {
  return Promise.reject(new Error('This migration has no way back.'));
}
