import knex, { type Knex } from 'knex';
import { migrationSource } from './migrations/index.js';

/** Injection token for the shared Knex instance. */
export const KNEX = Symbol('KNEX');

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} to connect to PostgreSQL.`);
  return value;
}

export function createKnex(): Knex {
  return knex({
    client: 'pg',
    connection: {
      host: required('DATABASE_HOST'),
      port: Number(process.env.DATABASE_PORT ?? 5432),
      database: required('DATABASE_NAME'),
      user: required('DATABASE_USER'),
      password: required('DATABASE_PASSWORD'),
    },
    migrations: { migrationSource, tableName: 'knex_migrations' },
  });
}
