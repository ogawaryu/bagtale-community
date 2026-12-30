import type { Knex } from 'knex';

/**
 * Plans and their payments. Free and PRO, priced per month (roots change the prices in the
 * backoffice); every adventurer starts on Free (`users.planId`). Billing (platform's
 * backoffice, through Asaas) moves them between plans and writes `payments`, one row per charge;
 * the user's name and the plan's are copied in so a row keeps reading right after a rename or a
 * deleted account.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('plans', (table) => {
    table.string('id', 16).primary();
    table.string('name', 30).notNullable();
    // In cents; 0 for Free.
    table.integer('priceCents').notNullable().defaultTo(0);
    table.integer('position').notNullable();
  });
  await knex('plans').insert([
    { id: 'free', name: 'Free', priceCents: 0, position: 0 },
    // A starting price; roots set the real one in the backoffice.
    { id: 'pro', name: 'PRO', priceCents: 1990, position: 1 },
  ]);

  await knex.schema.alterTable('users', (table) => {
    table
      .string('planId', 16)
      .notNullable()
      .defaultTo('free')
      .references('id')
      .inTable('plans');
  });

  await knex.schema.createTable('payments', (table) => {
    table.string('id', 64).primary();
    table
      .string('userId', 64)
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.string('userName', 60).notNullable();
    table.string('planId', 16).notNullable();
    table.string('planName', 30).notNullable();
    table.integer('amountCents').notNullable();
    table.string('currency', 3).notNullable().defaultTo('BRL');
    table.string('status', 16).notNullable().defaultTo('pending');
    table.string('method', 16);
    // Who processed it (asaas) and their id for the charge.
    table.string('provider', 32);
    table.string('providerId', 128);
    table.string('description', 200).notNullable().defaultTo('');
    table.timestamp('paidAt', { useTz: true });
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['createdAt'], 'IDX_payments_created');
    table.index(['userId'], 'IDX_payments_user');
    table.unique(['provider', 'providerId']);
  });
  await knex.raw(`
    ALTER TABLE payments ADD CONSTRAINT payments_status_check
    CHECK (status IN ('pending', 'paid', 'failed', 'refunded'))
  `);
  await knex.raw(`
    ALTER TABLE payments ADD CONSTRAINT payments_method_check
    CHECK (method IS NULL OR method IN ('card', 'pix', 'boleto'))
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('payments');
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('planId');
  });
  await knex.schema.dropTable('plans');
}
