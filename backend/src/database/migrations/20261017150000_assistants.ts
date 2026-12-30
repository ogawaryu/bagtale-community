import type { Knex } from 'knex';

/**
 * The AI assistants, run from the backoffice (platform's IA pages). `assistant_versions`:
 * every saved version of an agent's files (prompts, schemas, examples, settings), the latest being
 * the one in use; the backend seeds version 1 from the repository's agents/ folder, and going back
 * saves an old one again, so the history only grows. `assistant_calls`: one row per call to the
 * model, for the backoffice's history and numbers. It never keeps what the person wrote.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('assistant_versions', (table) => {
    table.increments('id').primary();
    table.string('agent', 60).notNullable();
    table.integer('version').notNullable();
    table.jsonb('files').notNullable();
    table.string('note', 200);
    // The admin's name, or "repositório" for versions read from the folder.
    table.string('createdBy', 120).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.unique(['agent', 'version'], {
      indexName: 'UQ_assistant_versions_agent_version',
    });
  });
  await knex.schema.createTable('assistant_calls', (table) => {
    table.bigIncrements('id').primary();
    table.string('agent', 60).notNullable();
    table.string('step', 40).notNullable();
    // 0 when the call ran on a draft (a test from the backoffice) or the folder.
    table.integer('version').notNullable();
    table.string('source', 20).notNullable();
    table.string('status', 20).notNullable();
    table.integer('durationMs').notNullable();
    table.integer('promptTokens');
    table.integer('completionTokens');
    table.string('error', 300);
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['createdAt'], 'IDX_assistant_calls_created');
    table.index(['agent', 'createdAt'], 'IDX_assistant_calls_agent');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('assistant_calls');
  await knex.schema.dropTable('assistant_versions');
}
