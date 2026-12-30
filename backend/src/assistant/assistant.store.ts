import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
import { KNEX } from '../database/knex.js';
import { AGENTS, type AgentId, agentDefinition } from './assistant.agents.js';
import type { CallOutcome } from './assistant.constants.js';
import {
  type AgentFiles,
  AssistantConfigError,
  readAgentFolder,
} from './assistant.config.js';

/** Who called the model: the app's people, a test in the admin API, or the admin API's eval. */
export type CallSource = 'app' | 'backoffice' | 'eval';

/** What went in and out of a call, for `assistant_call_payloads` (masked before it's written). */
export interface CallPayload {
  /** The step's input, to run it again or add it to the dataset. */
  input?: object;
  messages: { role: string; content: string }[];
  /** The model's answer as it came, without its reasoning. */
  answer?: unknown;
  /** Why the model answered so, in its own words (the schema's `reasoning`). */
  reasoning?: string;
}

/** One call to the model, for `assistant_calls`; what went in and out goes apart, in `payload`. */
export interface CallRecord {
  agent: AgentId;
  step: string;
  version: number;
  source: CallSource;
  status: 'ok' | 'error' | 'timeout';
  durationMs: number;
  promptTokens?: number;
  completionTokens?: number;
  error?: string;
  model?: string;
  finishReason?: string;
  /** The model's own confidence in its answer, 0 to 1. */
  confidence?: number;
  /** The queue job that asked for it, so the app's feedback finds the call. */
  jobId?: string;
  payload?: CallPayload;
}

/** A case of the dataset: a real input, curated in the admin API. */
export interface DatasetCase {
  id: number;
  step: string;
  input: object;
  expected: unknown;
  note: string | null;
}

/** The agent's files in use and their version (0: read from the folder, no version saved yet). */
export interface ActiveAgent {
  version: number;
  files: AgentFiles;
}

/** Who saved the versions that come from the repository's folder. */
export const REPOSITORY = 'repositório';

/** Calls older than this go: the admin API's history and numbers only look at recent weeks. */
const KEEP_CALLS_DAYS = 90;
/** What went in and out goes sooner, unless kept for the dataset: it's what people wrote. */
const KEEP_PAYLOADS_DAYS = 30;
const PURGE_EVERY_MS = 24 * 60 * 60 * 1000;

/** A file of an agent: a path inside its folder, never outside it. */
const FILE_PATH = /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_.-]*)*\.(md|json)$/i;
/**
 * All of an agent's files together: they go into the prompt, so they're small (~10 KB today), and
 * they fit the 100 KB request bodies the backend takes.
 */
const MAX_FILES_BYTES = 64 * 1024;

/**
 * The agents' versions in the database (`assistant_versions`): the latest is the one the assistant
 * uses, read again on every call so a version saved in the admin API applies at once. On start,
 * each agent without a version gets version 1 from its folder in agents/; one still on the
 * repository's files (never saved from the admin API) follows the folder when it changes.
 */
@Injectable()
export class AssistantStore
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger('Assistant');
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seed();
    void this.purge();
    this.timer = setInterval(() => void this.purge(), PURGE_EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** The agent's folder in the repository (its env var, or the default next to backend/). */
  dir(agent: AgentId): string {
    const definition = agentDefinition(agent);
    return resolve(
      this.config.get<string>(definition.dirEnv) ?? definition.defaultDir,
    );
  }

  /** The repository's files: the first version, and the admin API's "load the default". */
  defaults(agent: AgentId): Promise<AgentFiles> {
    return readAgentFolder(this.dir(agent));
  }

  /** The version in use; the folder's files when none was saved (or the database can't say). */
  async active(agent: AgentId): Promise<ActiveAgent> {
    try {
      const row = await this.latest(agent);
      if (row) return { version: row.version, files: row.files };
    } catch (error) {
      this.logger.warn(
        `Reading ${agent}'s version: ${(error as Error).message}`,
      );
    }
    return { version: 0, files: await this.defaults(agent) };
  }

  /**
   * Checks the files like the assistant reads them and saves them as the agent's next version, in
   * use from the next call. Throws AssistantConfigError, naming the file, when something's wrong.
   */
  async save(
    agent: AgentId,
    files: unknown,
    note: string | null,
    createdBy: string,
  ): Promise<number> {
    const checked = checkFiles(files);
    const definition = agentDefinition(agent);
    await definition.check(checked);
    // Its eval's cases too, so a broken cases.json shows here and not when the eval runs.
    definition.evalCases(checked);
    return this.insert(agent, checked, note, createdBy);
  }

  /**
   * Writes the call down, and what went in and out with e-mails, phones and CPFs masked; its id, or
   * undefined when it failed. A failure only goes to the log, never to the person waiting.
   */
  async record(call: CallRecord): Promise<number | undefined> {
    const { payload, ...row } = call;
    try {
      const [{ id }]: { id: number }[] = await this.db('assistant_calls')
        .insert({
          ...row,
          model: row.model?.slice(0, 120) ?? null,
          finishReason: row.finishReason?.slice(0, 20) ?? null,
          confidence: confidence(row.confidence),
          error: row.error?.slice(0, 300) ?? null,
        })
        .returning('id');
      if (payload)
        await this.db('assistant_call_payloads').insert({
          callId: id,
          input: payload.input ? JSON.stringify(redact(payload.input)) : null,
          messages: JSON.stringify(redact(payload.messages)),
          answer:
            payload.answer === undefined
              ? null
              : JSON.stringify(redact(payload.answer)),
          reasoning: payload.reasoning
            ? redact(payload.reasoning).slice(0, 1000)
            : null,
        });
      return Number(id);
    } catch (error) {
      this.logger.warn(`Recording a call: ${(error as Error).message}`);
      return undefined;
    }
  }

  /** What the person did with the job's suggestion; false when no call of that job is found. */
  async outcome(jobId: string, outcome: CallOutcome): Promise<boolean> {
    const updated = await this.db('assistant_calls')
      .where({ jobId })
      .update({ outcome });
    return updated > 0;
  }

  /** The agent's dataset cases, oldest first. */
  dataset(agent: AgentId): Promise<DatasetCase[]> {
    return this.db('assistant_dataset')
      .where({ agent })
      .orderBy('id')
      .select('id', 'step', 'input', 'expected', 'note');
  }

  /** Keeps an eval's results; a failure only goes to the log (the admin API still has Redis's). */
  async saveEvalRun(run: {
    agent: AgentId;
    version: number;
    source: string;
    summary: object;
    results: object;
  }): Promise<void> {
    try {
      await this.db('assistant_eval_runs').insert({
        ...run,
        summary: JSON.stringify(run.summary),
        results: JSON.stringify(run.results),
      });
    } catch (error) {
      this.logger.warn(`Saving an eval: ${(error as Error).message}`);
    }
  }

  /** Every agent without a version gets the folder's; one still on the repository's follows it. */
  async seed(): Promise<void> {
    for (const agent of Object.keys(AGENTS) as AgentId[]) {
      try {
        const files = await this.defaults(agent);
        await agentDefinition(agent).check(files);
        const latest = await this.latest(agent);
        if (latest && latest.createdBy !== REPOSITORY) continue;
        if (latest && isDeepStrictEqual(latest.files, files)) continue;
        // That very number: another process seeding at the same time (several backends starting
        // together, as in the e2e tests) gets the conflict and adds nothing.
        const version = (latest?.version ?? 0) + 1;
        const inserted = await this.db('assistant_versions')
          .insert({
            ...versionRow(
              agent,
              files,
              latest
                ? 'Atualizado do repositório'
                : 'Versão inicial do repositório',
              REPOSITORY,
            ),
            version,
          })
          .onConflict(['agent', 'version'])
          .ignore()
          .returning('version');
        if (inserted.length)
          this.logger.log(
            `${agent}: version ${version} from ${this.dir(agent)}`,
          );
      } catch (error) {
        this.logger.warn(
          `${agent}: not seeded from ${this.dir(agent)}: ${(error as Error).message}`,
        );
      }
    }
  }

  /**
   * Deletes what went in and out past KEEP_PAYLOADS_DAYS and calls past KEEP_CALLS_DAYS, but
   * never what was kept for the dataset (nor its call).
   */
  async purge(): Promise<number> {
    try {
      const payloads = await this.db('assistant_call_payloads')
        .where({ keep: false })
        .whereIn(
          'callId',
          this.db('assistant_calls')
            .select('id')
            .whereRaw(`"createdAt" < now() - make_interval(days => ?)`, [
              KEEP_PAYLOADS_DAYS,
            ]),
        )
        .delete();
      if (payloads)
        this.logger.log(`Removed ${payloads} old assistant call payloads`);
      const deleted = await this.db('assistant_calls')
        .whereRaw(`"createdAt" < now() - make_interval(days => ?)`, [
          KEEP_CALLS_DAYS,
        ])
        .whereNotExists(
          this.db('assistant_call_payloads')
            .select(this.db.raw('1'))
            .whereRaw('"callId" = assistant_calls.id')
            .where({ keep: true }),
        )
        .delete();
      if (deleted) this.logger.log(`Removed ${deleted} old assistant calls`);
      return deleted;
    } catch (error) {
      this.logger.warn(`Purging calls: ${(error as Error).message}`);
      return 0;
    }
  }

  private async latest(agent: AgentId) {
    const row:
      { version: number; files: AgentFiles; createdBy: string } | undefined =
      await this.db('assistant_versions')
        .where({ agent })
        .orderBy('version', 'desc')
        .first('version', 'files', 'createdBy');
    return row;
  }

  /** The next version number; two saves at once collide on the unique key, and one retries. */
  private async insert(
    agent: AgentId,
    files: AgentFiles,
    note: string | null,
    createdBy: string,
  ): Promise<number> {
    for (let attempt = 0; ; attempt++) {
      try {
        const [row]: { version: number }[] = await this.db('assistant_versions')
          .insert({
            version: this.db.raw(
              `(SELECT coalesce(max(version), 0) + 1 FROM assistant_versions WHERE agent = ?)`,
              [agent],
            ),
            ...versionRow(agent, files, note, createdBy),
          })
          .returning('version');
        return row.version;
      } catch (error) {
        if ((error as { code?: string }).code !== '23505' || attempt > 2)
          throw error;
      }
    }
  }
}

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
// Brazilian phones: +55, area code with or without parentheses, 8 or 9 digits, maybe split.
const PHONE = /(\+?55[\s-]?)?\(?\b\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}\b/g;

/** Masks e-mails, CPFs and phones in every string of the value, before it's written down. */
export function redact<T>(value: T): T {
  if (typeof value === 'string')
    return value
      .replace(EMAIL, '[email]')
      .replace(CPF, '[cpf]')
      .replace(PHONE, '[telefone]') as T;
  if (Array.isArray(value)) return value.map(redact) as T;
  if (typeof value === 'object' && value !== null)
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redact(item)]),
    ) as T;
  return value;
}

/** The model's confidence, only when it's a number from 0 to 1. */
function confidence(value: unknown): number | null {
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : null;
}

function versionRow(
  agent: AgentId,
  files: AgentFiles,
  note: string | null,
  createdBy: string,
) {
  return {
    agent,
    files: JSON.stringify(files),
    note: note?.trim().slice(0, 200) || null,
    createdBy: createdBy.slice(0, 120),
  };
}

/** What a version stores: text files with paths inside the agent's folder, small enough. */
function checkFiles(value: unknown): AgentFiles {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new AssistantConfigError('Envie os arquivos do agente.');
  const files: AgentFiles = {};
  let bytes = 0;
  for (const [path, content] of Object.entries(value)) {
    if (!FILE_PATH.test(path) || path === 'README.md')
      throw new AssistantConfigError(`${path}: nome de arquivo inválido.`);
    if (typeof content !== 'string')
      throw new AssistantConfigError(`${path}: o conteúdo deve ser texto.`);
    bytes += Buffer.byteLength(content);
    files[path] = content;
  }
  if (bytes > MAX_FILES_BYTES)
    throw new AssistantConfigError(
      `Os arquivos passam de ${MAX_FILES_BYTES / 1024} KB juntos.`,
    );
  return files;
}
