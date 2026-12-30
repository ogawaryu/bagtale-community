import type { Knex } from 'knex';

/** Lower limits than an installation starts with, so the tests reach them. */
export const TEST_LIMITS = {
  maxStories: 10,
  maxSlides: 10,
  maxPhotosPerSlide: 1,
  maxAiPerMonth: 20,
  branding: true,
};

/** Every account starts on `free`: these become its limits; `pro` keeps the open ones. */
export async function lowerLimits(db: Knex): Promise<() => Promise<void>> {
  const before = (await db('plans')
    .where({ id: 'free' })
    .first(...Object.keys(TEST_LIMITS))) as Record<string, unknown>;
  await db('plans').where({ id: 'free' }).update(TEST_LIMITS);
  return async () => {
    await db('plans').where({ id: 'free' }).update(before);
  };
}
