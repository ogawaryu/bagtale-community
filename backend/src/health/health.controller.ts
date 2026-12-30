import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { Public } from '../auth/decorators.js';
import { KNEX } from '../database/knex.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(@Inject(KNEX) private readonly db: Knex) {}

  @Get()
  async check(): Promise<{ status: string; database: string }> {
    try {
      await this.db.raw('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
