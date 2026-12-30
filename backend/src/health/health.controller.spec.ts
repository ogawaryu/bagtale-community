import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { KNEX } from '../database/knex.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;
  const db = { raw: vi.fn() };

  beforeEach(async () => {
    db.raw.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: KNEX, useValue: db }],
    }).compile();

    controller = module.get(HealthController);
  });

  it('returns ok when the database responds', async () => {
    db.raw.mockResolvedValue({ rows: [{ '?column?': 1 }] });
    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('throws 503 when the database is unreachable', async () => {
    db.raw.mockRejectedValue(new Error('connection refused'));
    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
