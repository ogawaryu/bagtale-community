import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Plan } from '../plans/plan.js';
import { redisConfig } from '../redis.js';

/** Calls one search may make (its keystrokes, after the debounce). */
export const CALLS_PER_SEARCH = 10;
/** Against scripts and bots, on any plan. */
export const CALLS_PER_MINUTE_PER_USER = 20;
export const CALLS_PER_MINUTE_PER_ADDRESS = 60;

const DAY_SECONDS = 26 * 60 * 60;

/** Refused for the plan's daily searches (or a burst): 429, with `limit: 'searches'`. */
export class SearchLimitException extends HttpException {
  constructor(message: string) {
    super({ message, limit: 'searches' }, HttpStatus.TOO_MANY_REQUESTS);
  }
}

/** Today in Brazil, as the day the daily searches belong to ("2026-10-16"). */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(now);
}

/**
 * Counts address searches in Redis, under the project's prefix. A search is a `session` (all the
 * keystrokes until a place is picked): the day counts each session once, the session caps its
 * calls, and per-minute caps by user and by address stop scripts. If Redis is down, searches are
 * refused rather than left uncounted.
 */
@Injectable()
export class GeoLimits implements OnModuleDestroy {
  private readonly logger = new Logger(GeoLimits.name);
  private readonly redis: Redis;

  constructor(config: ConfigService) {
    const { redis, prefix } = redisConfig(config);
    this.redis = new Redis({
      ...redis,
      keyPrefix: `${prefix}:geo:`,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
    this.redis.on('error', (error: Error) =>
      this.logger.warn(`Redis: ${error.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.redis.disconnect();
  }

  /** Searches started today. */
  async usedToday(userId: string): Promise<number> {
    try {
      await this.connect();
      return (await this.redis.scard(`day:${userId}:${today()}`)) || 0;
    } catch {
      return 0;
    }
  }

  /**
   * Lets one call to Mapbox through for `session` (a new session counts as a search), or throws.
   * `reverse` calls (naming a slide) are a search of their own.
   */
  async take(
    user: { id: string },
    plan: Plan,
    session: string,
    address: string,
  ): Promise<void> {
    const day = `day:${user.id}:${today()}`;
    const calls = `s:${session}`;
    try {
      await this.connect();
      const minute = Math.floor(Date.now() / 60_000);
      const [byUser, byAddress, inSession, known, searches] = (await this.redis
        .multi()
        .incr(`m:u:${user.id}:${minute}`)
        .expire(`m:u:${user.id}:${minute}`, 90)
        .incr(`m:a:${address}:${minute}`)
        .expire(`m:a:${address}:${minute}`, 90)
        .incr(calls)
        .expire(calls, 30 * 60)
        .sismember(day, session)
        .scard(day)
        .exec()
        .then((results) =>
          [0, 2, 4, 6, 7].map((index) => Number(results?.[index]?.[1] ?? 0)),
        )) as number[];
      if (
        byUser > CALLS_PER_MINUTE_PER_USER ||
        byAddress > CALLS_PER_MINUTE_PER_ADDRESS
      )
        throw new SearchLimitException(
          'Muitas buscas seguidas. Espere um minuto e tente de novo.',
        );
      if (inSession > CALLS_PER_SEARCH)
        throw new SearchLimitException(
          'Essa busca já fez muitas consultas. Escolha um lugar ou comece outra.',
        );
      // A session not seen today is a new search: it needs room in the day.
      if (!known) {
        if (searches >= plan.maxSearchesPerDay)
          throw new SearchLimitException(
            `Você usou as ${plan.maxSearchesPerDay} buscas de hoje. Amanhã a contagem recomeça.`,
          );
        await this.redis
          .multi()
          .sadd(day, session)
          .expire(day, DAY_SECONDS)
          .exec();
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.warn(`Search limits: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'A busca está indisponível agora. Tente de novo em instantes.',
      );
    }
  }

  private async connect(): Promise<void> {
    if (this.redis.status === 'wait') await this.redis.connect();
  }
}
