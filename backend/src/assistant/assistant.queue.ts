import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type ConnectionOptions, type Job, Queue, Worker } from 'bullmq';
import { currentLocale, type Locale } from '../i18n/locale.js';
import { translate } from '../i18n/messages.js';
import { redisConfig } from '../redis.js';
import type { User } from '../users/user.js';
import type { SlideDraftDto, StoryTitleDraftDto } from './assistant.dto.js';
import type { ProfileInput } from './assistant.config.js';
import {
  AssistantService,
  type ProfileDraft,
  type SlideDraft,
} from './assistant.service.js';

type NewJob =
  | { kind: 'slide'; input: SlideDraftDto }
  | { kind: 'title'; input: StoryTitleDraftDto }
  | { kind: 'profile'; input: ProfileInput };
/** `locale`: the language the adventurer asked in, for the model to answer in. */
type JobData = NewJob & { userId: string; locale?: Locale };
type JobResult = SlideDraft | ProfileDraft;

/** Runs a job on the model, by its kind; its calls carry the job's id, for the app's feedback. */
function run(
  assistant: AssistantService,
  data: JobData,
  jobId?: string,
): Promise<JobResult> {
  const options = { jobId, locale: data.locale };
  switch (data.kind) {
    case 'slide':
      return assistant.draftSlide(data.input, options);
    case 'title':
      return assistant.draftTitle(data.input, options);
    case 'profile':
      return assistant.draftProfile(data.input, options);
  }
}

/** Where a job stands, as the app polls it. */
export type JobStatus =
  | { status: 'queued'; position: number }
  | { status: 'running' }
  | { status: 'done'; result: JobResult }
  | { status: 'failed'; error: string };

const QUEUE = 'assistant';
/** Past this many waiting, new calls are refused instead of waiting for minutes. */
const MAX_WAITING = 50;
/** Finished jobs stay this long for the app to pick up their result and tell what became of it. */
const KEEP_SECONDS = 60 * 60;

/**
 * Queues the assistant's model calls in Redis (BullMQ) so the local model, slow on a CPU, takes
 * them `ASSISTANT_CONCURRENCY` at a time (1 by default, like llama-server's single slot) instead of
 * all at once. Requests answer at once with a job id; the app polls the job for its result.
 */
@Injectable()
export class AssistantQueue implements OnModuleDestroy {
  private readonly logger = new Logger(AssistantQueue.name);
  private readonly queue: Queue<JobData, JobResult>;
  private readonly worker: Worker<JobData, JobResult>;

  constructor(config: ConfigService, assistant: AssistantService) {
    const { redis, prefix } = redisConfig(config);
    // Adding fails at once when Redis is down, instead of hanging the request until it's back.
    const queueConnection: ConnectionOptions = {
      ...redis,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    };
    this.queue = new Queue(QUEUE, {
      connection: queueConnection,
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
      (job: Job<JobData, JobResult>) => run(assistant, job.data, job.id),
      {
        // The worker waits on Redis forever by design (maxRetriesPerRequest: null).
        connection: { ...redis, maxRetriesPerRequest: null },
        prefix,
        concurrency: Number(config.get('ASSISTANT_CONCURRENCY') ?? 1) || 1,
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

  /**
   * Queues a call for the user and answers its id. One at a time per user, so a few people
   * can't fill the queue for everyone.
   */
  async add(user: User, job: NewJob): Promise<string> {
    try {
      const pending = await this.queue.getJobs(['waiting', 'active']);
      if (pending.some((other) => other.data.userId === user.id))
        throw new ServiceUnavailableException(
          'Espere o seu pedido anterior ao assistente terminar.',
        );
      if (pending.length >= MAX_WAITING)
        throw new ServiceUnavailableException(
          'O assistente está com muitos pedidos. Tente de novo em instantes.',
        );
      const added = await this.queue.add(job.kind, {
        ...job,
        userId: user.id,
        locale: currentLocale(),
      });
      return added.id!;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn(`Could not queue: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'O assistente está indisponível. Tente de novo em instantes.',
      );
    }
  }

  /** Whether the job is the user's own (false when it's gone or someone else's). */
  async owns(user: User, id: string): Promise<boolean> {
    const job = await this.queue.getJob(id).catch(() => undefined);
    return !!job && job.data.userId === user.id;
  }

  /** The user's own job; anyone else's, or one already cleaned up, is 404. */
  async status(user: User, id: string): Promise<JobStatus> {
    let job: Job<JobData, JobResult> | undefined;
    try {
      job = await this.queue.getJob(id);
    } catch (error) {
      this.logger.warn(`Could not read job: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'O assistente está indisponível. Tente de novo em instantes.',
      );
    }
    if (!job || job.data.userId !== user.id)
      throw new NotFoundException('Pedido não encontrado.');
    const state = await job.getState();
    if (state === 'completed')
      return { status: 'done', result: job.returnvalue };
    if (state === 'failed')
      return {
        status: 'failed',
        // AssistantService's errors are written for the user; anything else stays generic.
        error: translate(
          job.failedReason?.startsWith('O assistente')
            ? job.failedReason
            : 'O assistente não respondeu. Tente de novo em instantes.',
        ),
      };
    if (state === 'active') return { status: 'running' };
    const waiting = await this.queue.getWaiting();
    // The ones queued before it, plus itself.
    const ahead = waiting.filter((other) => other.timestamp < job.timestamp);
    return { status: 'queued', position: ahead.length + 1 };
  }
}
