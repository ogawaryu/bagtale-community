// Global setup for the e2e tests: a fresh `<DATABASE_NAME>_test` database on every run, so the
// tests never touch development data. The app migrates it on startup.
import knex from 'knex';

export async function setup(): Promise<void> {
  const database = process.env.DATABASE_NAME ?? '';
  // It's dropped below: never let that be the development database.
  if (!database.endsWith('_test'))
    throw new Error(
      `Refusing to recreate "${database}": not a _test database.`,
    );
  const admin = knex({
    client: 'pg',
    connection: {
      host: process.env.DATABASE_HOST,
      port: Number(process.env.DATABASE_PORT ?? 5432),
      user: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      // Any database but the one being recreated: template1 always exists (`postgres` may not).
      database: 'template1',
    },
  });
  try {
    await admin.raw('DROP DATABASE IF EXISTS ?? WITH (FORCE)', [database]);
    await admin.raw('CREATE DATABASE ??', [database]);
  } finally {
    await admin.destroy();
  }
}
