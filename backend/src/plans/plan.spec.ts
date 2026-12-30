import { HttpStatus } from '@nestjs/common';
import type { Knex } from 'knex';
import {
  PlanLimitException,
  assertEditable,
  assertRoom,
  readUsage,
  type Plan,
} from './plan.js';

const FREE: Plan = {
  id: 'free',
  name: 'Padrão',
  maxStories: 10,
  maxSlides: 15,
  maxSearchesPerDay: 30,
  maxPhotosPerSlide: 1,
  maxAiPerMonth: 20,
  branding: true,
};

function query(result: unknown) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'join', 'where', 'forUpdate'])
    builder[method] = vi.fn(() => builder);
  builder.first = vi.fn(() => Promise.resolve(result));
  builder.count = vi.fn(() => Promise.resolve(result));
  return builder;
}

function database(values: Record<string, unknown>): Knex {
  return vi.fn((table: string) => query(values[table])) as unknown as Knex;
}

describe('plan limits', () => {
  it('reports story usage as a number', async () => {
    await expect(
      readUsage(database({ stories: [{ count: '7' }] }), 'user-1'),
    ).resolves.toEqual({ stories: 7 });
  });

  it('returns the response expected by the client', () => {
    const error = new PlanLimitException('stories', 10);
    expect(error.getStatus()).toBe(HttpStatus.PAYMENT_REQUIRED);
    expect(error.getResponse()).toEqual({
      message: 'O limite é de 10 histórias por conta.',
      limit: 'stories',
    });
  });

  it('refuses a new story when usage has reached the plan limit', async () => {
    const db = database({
      users: { id: 'user-1' },
      plans: FREE,
      stories: [{ count: '10' }],
    });
    await expect(assertRoom(db, 'user-1', 'stories')).rejects.toMatchObject({
      status: HttpStatus.PAYMENT_REQUIRED,
    });
  });

  it('keeps stories editable at the exact limits', async () => {
    const db = database({
      plans: FREE,
      stories: [{ count: '10' }],
      slides: [{ count: '15' }],
    });
    await expect(
      assertEditable(db, { id: 'user-1' }, { id: 'story-1' }),
    ).resolves.toBeUndefined();
  });

  it('keeps a story with more slides than the plan editable', async () => {
    const db = database({
      plans: FREE,
      stories: [{ count: '10' }],
      slides: [{ count: '30' }],
    });
    await expect(
      assertEditable(db, { id: 'user-1' }, { id: 'story-1' }),
    ).resolves.toBeUndefined();
  });

  it('locks editing with excess stories after a downgrade', async () => {
    const db = database({
      plans: FREE,
      stories: [{ count: '11' }],
    });
    try {
      await assertEditable(db, { id: 'user-1' }, { id: 'story-1' });
      expect.fail('Expected the story to be locked');
    } catch (error) {
      expect(error).toBeInstanceOf(PlanLimitException);
      expect((error as PlanLimitException).getResponse()).toMatchObject({
        limit: 'locked',
      });
    }
  });
});
