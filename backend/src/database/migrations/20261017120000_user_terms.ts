import type { Knex } from 'knex';

/** When the adventurer accepted the Termos de Uso and Política de Privacidade, and which version. */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.timestamp('termsAcceptedAt', { useTz: true });
    table.string('termsVersion', 20);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('termsAcceptedAt');
    table.dropColumn('termsVersion');
  });
}
