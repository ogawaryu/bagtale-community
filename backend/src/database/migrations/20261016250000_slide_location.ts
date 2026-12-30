import type { Knex } from 'knex';

/**
 * Where each slide is: country (and its ISO code, for the flag), state and city, from Mapbox's
 * reverse geocoding. `locatedLng`/`locatedLat` are the point they were found for, so a moved pin
 * is looked up again; null until the first lookup (older slides are filled as they're opened).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('slides', (table) => {
    table.string('country', 80);
    table.string('countryCode', 2);
    table.string('region', 80);
    table.string('city', 80);
    table.double('locatedLng');
    table.double('locatedLat');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('slides', (table) => {
    table.dropColumns(
      'country',
      'countryCode',
      'region',
      'city',
      'locatedLng',
      'locatedLat',
    );
  });
}
