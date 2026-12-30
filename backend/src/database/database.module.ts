import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { createKnex, KNEX } from './knex.js';

@Global()
@Module({
  providers: [
    {
      provide: KNEX,
      useFactory: async (): Promise<Knex> => {
        const db = createKnex();
        // Schema changes only go through migrations, and they always run on startup.
        const [, applied] = (await db.migrate.latest()) as [number, string[]];
        if (applied.length)
          new Logger('Database').log(
            `Migrations applied: ${applied.join(', ')}`,
          );
        return db;
      },
    },
  ],
  exports: [KNEX],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(KNEX) private readonly db: Knex) {}

  onApplicationShutdown(): Promise<void> {
    return this.db.destroy();
  }
}
