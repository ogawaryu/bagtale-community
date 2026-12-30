import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// Needs PostgreSQL running (`yarn dev`, or `docker compose -f ../compose.dev.yml up -d`).
if (existsSync('../.env')) process.loadEnvFile('../.env');
// Set here, not in test.env, so the global setup that recreates the database sees it too.
// The tests run on the host, next to the published port.
process.env.DATABASE_HOST = 'localhost';
// The tests never call Mapbox (the place lookups fail quietly; geo.e2e stubs it).
process.env.MAPBOX_TOKEN = '';
process.env.VITE_MAPBOX_TOKEN = '';
// Never e-mail anyone from the tests: without a key the mail service only logs.
process.env.RESEND_API_KEY = '';
// Redis is the development one: the tests' keys (queues, search counts) get their own prefix.
if (!process.env.REDIS_PREFIX?.endsWith('-test'))
  process.env.REDIS_PREFIX = `${process.env.REDIS_PREFIX ?? 'bagtale'}-test`;
if (!process.env.DATABASE_NAME?.endsWith('_test'))
  process.env.DATABASE_NAME = `${process.env.DATABASE_NAME}_test`;

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/database.ts'],
    // The suites share the test database, so they run one at a time.
    fileParallelism: false,
  },
});
