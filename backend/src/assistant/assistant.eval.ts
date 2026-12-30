import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Job, Queue, Worker } from 'bullmq';
import { type AgentId, agentDefinition } from './assistant.agents.js';
import type { AgentFiles } from './assistant.config.js';
import { redisConfig } from '../redis.js';
import {
  AssistantService,
  type CallTrace,
  type RunOptions,
} from './assistant.service.js';
import { AssistantStore } from './assistant.store.js';

/** Which cases run: the agent's eval/cases.json, the admin API's dataset, or both. */
export type EvalSource = 'cases' | 'dataset' | 'both';
export const EVAL_SOURCES: readonly EvalSource[] = ['cases', 'dataset', 'both'];

interface EvalData {
  agent: AgentId;
  /** A draft's files; the version in use when absent. */
  files?: AgentFiles;
  source?: EvalSource;
}

interface EvalCase {
  label: string;
  steps: { step: string; input: object; expected?: unknown }[];
}

/** One step of a case: what went in and what came out (or why it didn't). */
export interface EvalStepResult {
  step: string;
  input: object;
  output?: unknown;
  /** The dataset's good answer, to compare with. */
  expected?: unknown;
  error?: string;
  durationMs: number;
  promptTokens?: number;
  completionTokens?: number;
}

export interface EvalResult {
  /** The version that ran (0: a draft). */
  version: number;
  total: number;
  cases: { label: string; steps: EvalStepResult[] }[];
}

export type EvalStatus =
  | { status: 'queued' | 'running'; done: number; total: number }
  | { status: 'done'; result: EvalResult }
  | { status: 'failed'; error: string };

const QUEUE = 'assistant-eval';
/** The admin API has this long to read an eval's results. */
const KEEP_SECONDS = 60 * 60;

/**
 * Runs an agent's eval (its `eval/cases.json`) for the admin API: every case's steps, one after
 * the other, on the version in use or a draft. Its own queue, one eval at a time, so a long eval
 * never holds the app's calls back: the model's slots take both.
 */
@Injectable()
export class AssistantEval implements OnModuleDestroy {
  private readonly logger = new Logger(AssistantEval.name);
  private readonly queue: Queue<EvalData, EvalResult>;
  private readonly worker: Worker<EvalData, EvalResult>;

  constructor(
    config: ConfigService,
    private readonly assistant: AssistantService,
    private readonly store: AssistantStore,
  ) {
    const { redis, prefix } = redisConfig(config);
    this.queue = new Queue(QUEUE, {
      connection: {
        ...redis,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
      },
      prefix,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: { age: KEEP_SECONDS },
        removeOnFail: { age: KEEP_SECONDS },
      },
    });
    this.queue.on('error', (error) =>
      this.logger.warn(`Queue: ${error.message}`),
    );
    this.worker = new Worker(
      QUEUE,
      (job: Job<EvalData, EvalResult>) => this.run(job),
      {
        connection: { ...redis, maxRetriesPerRequest: null },
        prefix,
        concurrency: 1,
      },
    );
    this.worker.on('error', (error) =>
      this.logger.warn(`Worker: ${error.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
  }

  /** Queues the eval; its cases are checked first, so a broken cases.json answers at once. */
  async add(
    agent: AgentId,
    files?: AgentFiles,
    source: EvalSource = 'cases',
  ): Promise<string> {
    const cases = await this.cases(
      agent,
      files ?? (await this.store.active(agent)).files,
      source,
    );
    if (!cases.length)
      throw new NotFoundException(
        source === 'dataset'
          ? 'O dataset deste agente está vazio: promova chamadas pela API de administração.'
          : 'Este agente não tem casos de eval (eval/cases.json).',
      );
    try {
      const job = await this.queue.add('eval', { agent, files, source });
      return job.id!;
    } catch (error) {
      this.logger.warn(`Could not queue: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'A fila do eval está indisponível (Redis).',
      );
    }
  }

  async status(id: string): Promise<EvalStatus> {
    const job = await this.queue.getJob(id).catch(() => undefined);
    if (!job) throw new NotFoundException('Eval não encontrado.');
    const state = await job.getState();
    if (state === 'completed')
      return { status: 'done', result: job.returnvalue };
    if (state === 'failed')
      return { status: 'failed', error: job.failedReason ?? 'O eval falhou.' };
    const progress = job.progress as { done?: number; total?: number };
    return {
      status: state === 'active' ? 'running' : 'queued',
      done: progress?.done ?? 0,
      total: progress?.total ?? 0,
    };
  }

  private async run(job: Job<EvalData, EvalResult>): Promise<EvalResult> {
    const { agent, files, source = 'cases' } = job.data;
    const active = files
      ? { version: 0, files }
      : await this.store.active(agent);
    const cases = await this.cases(agent, active.files, source);
    const result: EvalResult = {
      version: active.version,
      total: cases.length,
      cases: [],
    };
    for (const item of cases) {
      const steps: EvalStepResult[] = [];
      for (const { step, input, expected } of item.steps) {
        const trace: CallTrace[] = [];
        const run: RunOptions = {
          files: active.files,
          version: active.version,
          source: 'eval',
          trace,
        };
        const started = Date.now();
        try {
          const output = await this.assistant.runStep(agent, step, input, run);
          steps.push({
            step,
            input,
            output,
            ...(expected !== undefined ? { expected } : {}),
            ...usage(trace, started),
          });
        } catch (error) {
          steps.push({
            step,
            input,
            ...(expected !== undefined ? { expected } : {}),
            // The model's own failure says more than the "try again" the app shows.
            error: trace.at(-1)?.error ?? (error as Error).message,
            ...usage(trace, started),
          });
        }
      }
      result.cases.push({ label: item.label, steps });
      await job.updateProgress({
        done: result.cases.length,
        total: cases.length,
      });
    }
    await this.store.saveEvalRun({
      agent,
      version: active.version,
      source,
      summary: summarize(result),
      results: result,
    });
    return result;
  }

  /** The cases from cases.json, the dataset (one step each, with its expected answer), or both. */
  private async cases(
    agent: AgentId,
    files: AgentFiles,
    source: EvalSource,
  ): Promise<EvalCase[]> {
    const fromFiles: EvalCase[] =
      source === 'dataset' ? [] : agentDefinition(agent).evalCases(files);
    if (source === 'cases') return fromFiles;
    const dataset = await this.store.dataset(agent);
    return [
      ...fromFiles,
      ...dataset.map((item) => ({
        label: `Dataset #${item.id}${item.note ? ` · ${item.note}` : ''}`,
        steps: [
          {
            step: item.step,
            input: item.input,
            ...(item.expected != null ? { expected: item.expected } : {}),
          },
        ],
      })),
    ];
  }
}

/** The eval's numbers: steps, failures and the time and tokens they took. */
function summarize(result: EvalResult) {
  const steps = result.cases.flatMap((item) => item.steps);
  const total = (pick: (step: EvalStepResult) => number | undefined) =>
    steps.reduce((sum, step) => sum + (pick(step) ?? 0), 0);
  return {
    cases: result.total,
    steps: steps.length,
    errors: steps.filter((step) => step.error).length,
    durationMs: total((step) => step.durationMs),
    promptTokens: total((step) => step.promptTokens),
    completionTokens: total((step) => step.completionTokens),
  };
}

/** The step's time and tokens, from its call to the model (or the clock when it never got there). */
function usage(trace: CallTrace[], started: number) {
  const call = trace.at(-1);
  return {
    durationMs: call?.durationMs ?? Date.now() - started,
    promptTokens: call?.promptTokens,
    completionTokens: call?.completionTokens,
  };
}
