import type { ConfigService } from '@nestjs/config';

/** `redis://[:password@]host:port[/db]` as the options ioredis (and BullMQ over it) takes. */
export function redisOptions(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    username: parsed.username || undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: Number(parsed.pathname.slice(1) || 0),
  };
}

/** Redis is shared with the machine's other projects: our keys live under our own prefix. */
export function redisConfig(config: ConfigService) {
  return {
    redis: redisOptions(
      config.get<string>('REDIS_URL') ?? 'redis://localhost:6379',
    ),
    prefix: config.get<string>('REDIS_PREFIX') ?? 'bagtale',
  };
}
