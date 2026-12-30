import type { Knex } from 'knex';

/**
 * What the backoffice needs to understand and improve the assistants (platform's IA pages).
 * `assistant_calls` gains the model, why it stopped, its own confidence, what the person did with
 * the suggestion (`outcome`, from the app) and the queue job that asked for it.
 * `assistant_call_payloads`: what went in and out of a call (prompt, step input, answer and the
 * model's reasoning), with e-mails, phones and CPFs masked and no one's id, gone after 30 days
 * unless kept for the dataset. `assistant_reviews`: the backoffice's grades and problem tags.
 * `assistant_dataset`: real inputs curated for the eval. `assistant_eval_runs`: every eval's
 * results, to compare versions over time.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('assistant_calls', (table) => {
    table.string('model', 120);
    table.string('finishReason', 20);
    table.float('confidence');
    table.string('outcome', 20);
    table.string('jobId', 60);
    table.index(['jobId'], 'IDX_assistant_calls_job');
  });
  await knex.raw(
    `ALTER TABLE assistant_calls ADD CONSTRAINT "CHK_assistant_calls_outcome" CHECK (outcome IN ('accepted', 'edited', 'discarded'))`,
  );
  await knex.schema.createTable('assistant_call_payloads', (table) => {
    table
      .bigInteger('callId')
      .primary()
      .references('id')
      .inTable('assistant_calls')
      .onDelete('CASCADE');
    table.jsonb('input');
    table.jsonb('messages').notNullable();
    table.jsonb('answer');
    table.text('reasoning');
    // Kept for the dataset: the purge leaves it (and its call) alone.
    table.boolean('keep').notNullable().defaultTo(false);
  });
  await knex.schema.createTable('assistant_reviews', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('callId')
      .notNullable()
      .references('id')
      .inTable('assistant_calls')
      .onDelete('CASCADE');
    // -1 bad, 0 so-so, 1 good.
    table.smallint('rating').notNullable();
    table.specificType('tags', 'text[]').notNullable().defaultTo('{}');
    table.string('note', 500);
    // The admin's name, or "llm-judge".
    table.string('reviewer', 120).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['callId'], 'IDX_assistant_reviews_call');
  });
  await knex.raw(
    `ALTER TABLE assistant_reviews ADD CONSTRAINT "CHK_assistant_reviews_rating" CHECK (rating BETWEEN -1 AND 1)`,
  );
  await knex.schema.createTable('assistant_dataset', (table) => {
    table.increments('id').primary();
    table.string('agent', 60).notNullable();
    table.string('step', 40).notNullable();
    table.jsonb('input').notNullable();
    // A good answer to compare with, when someone wrote or approved one.
    table.jsonb('expected');
    // The call it came from; null once that call is gone.
    table
      .bigInteger('fromCallId')
      .references('id')
      .inTable('assistant_calls')
      .onDelete('SET NULL');
    table.string('note', 200);
    table.string('createdBy', 120).notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['agent', 'step'], 'IDX_assistant_dataset_agent');
  });
  await knex.schema.createTable('assistant_eval_runs', (table) => {
    table.increments('id').primary();
    table.string('agent', 60).notNullable();
    // 0: a draft.
    table.integer('version').notNullable();
    // cases.json, the dataset, or both.
    table.string('source', 20).notNullable();
    table.jsonb('summary').notNullable();
    table.jsonb('results').notNullable();
    table
      .timestamp('createdAt', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['agent', 'createdAt'], 'IDX_assistant_eval_runs_agent');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('assistant_eval_runs');
  await knex.schema.dropTable('assistant_dataset');
  await knex.schema.dropTable('assistant_reviews');
  await knex.schema.dropTable('assistant_call_payloads');
  await knex.raw(
    `ALTER TABLE assistant_calls DROP CONSTRAINT "CHK_assistant_calls_outcome"`,
  );
  await knex.schema.alterTable('assistant_calls', (table) => {
    table.dropIndex(['jobId'], 'IDX_assistant_calls_job');
    table.dropColumns(
      'model',
      'finishReason',
      'confidence',
      'outcome',
      'jobId',
    );
  });
}
