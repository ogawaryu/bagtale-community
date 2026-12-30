import { HttpException, HttpStatus } from '@nestjs/common';
import type { Knex } from 'knex';
import type { User } from '../users/user.js';

/** The limits every account starts with, and a second set to give some accounts (`users.planId`). */
export const PLAN_IDS = ['free', 'pro'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** What an account can do. Nothing is sold: whoever runs the installation edits the `plans` table. */
export type Plan = {
  id: PlanId;
  name: string;
  maxStories: number;
  maxSlides: number;
  /** Address searches a day (Mapbox calls cost money). */
  maxSearchesPerDay: number;
  /** Photos a slide can get (never over PHOTOS_PER_SLIDE). */
  maxPhotosPerSlide: number;
  /** "Gerar com IA" uses a month (Brazil's); null for no limit. */
  maxAiPerMonth: number | null;
  /** Stories carry "Feito com Bagtale" (player and link preview). */
  branding: boolean;
};

export const LIMITED = ['stories', 'slides', 'photos', 'ai'] as const;
export type Limited = (typeof LIMITED)[number];
export type PlanLimit = Limited | 'locked';
export type Usage = { stories: number };

const PLAN_COLUMNS = [
  'id',
  'name',
  'maxStories',
  'maxSlides',
  'maxSearchesPerDay',
  'maxPhotosPerSlide',
  'maxAiPerMonth',
  'branding',
] as const;

const LIMIT_OF: Record<'stories', 'maxStories'> = {
  stories: 'maxStories',
};

export function listPlans(db: Knex): Promise<Plan[]> {
  return db('plans')
    .select(...PLAN_COLUMNS)
    .orderBy('position', 'asc');
}

export async function readUserPlan(db: Knex, userId: string): Promise<Plan> {
  const plan: Plan | undefined = await db('plans')
    .select(...PLAN_COLUMNS.map((column) => `plans.${column}`))
    .join('users', 'users.planId', 'plans.id')
    .where('users.id', userId)
    .first();
  if (!plan) throw new Error(`User ${userId} has no plan.`);
  return plan;
}

export async function readUsage(db: Knex, userId: string): Promise<Usage> {
  const [{ count }] = await db('stories')
    .where({ userId })
    .count<{ count: string }[]>({ count: '*' });
  return { stories: Number(count) };
}

/** Refused because the adventurer's plan has no room or leaves this story read-only. */
export class PlanLimitException extends HttpException {
  constructor(what: PlanLimit, limit?: number) {
    const message =
      what === 'locked'
        ? 'Você tem mais histórias do que o limite por conta: elas ficam somente para leitura até você excluir as excedentes.'
        : what === 'stories'
          ? `O limite é de ${limit} histórias por conta.`
          : what === 'slides'
            ? `O limite é de ${limit} slides por história.`
            : what === 'photos'
              ? `O limite é de ${limit} ${limit === 1 ? 'foto' : 'fotos'} por slide.`
              : `Você usou os ${limit} usos de "Gerar com IA" deste mês.`;
    super({ message, limit: what }, HttpStatus.PAYMENT_REQUIRED);
  }
}

/**
 * Locks the user row and refuses when their plan has no room for one more item. Call this in the
 * same transaction that creates it so concurrent requests cannot both take the last place.
 */
export async function assertRoom(
  db: Knex,
  userId: string,
  what: 'stories',
): Promise<void> {
  await db('users').where({ id: userId }).forUpdate().first('id');
  const plan = await readUserPlan(db, userId);
  const limit = plan[LIMIT_OF[what]];
  const usage = (await readUsage(db, userId)).stories;
  if (usage >= limit) throw new PlanLimitException(what, limit);
}

/** A structural story shape keeps plan rules independent from the stories module. */
export type EditableStory = { id: string };

/**
 * An account with more stories than its limit (it was lowered) can delete them, but not edit until it's
 * within it. A story with more slides than the plan stays editable: it just can't get new ones.
 */
export async function assertEditable(
  db: Knex,
  user: Pick<User, 'id'>,
  // Kept for callers: a story's own size no longer locks it.
  _story: EditableStory,
): Promise<void> {
  const plan = await readUserPlan(db, user.id);
  const usage = await readUsage(db, user.id);
  if (usage.stories > plan.maxStories) throw new PlanLimitException('locked');
}

/** The month "Gerar com IA" uses belong to, in Brazil ("2026-10"). */
export function aiMonth(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(now);
}

/** "Gerar com IA" uses this month. */
export async function readAiUsage(db: Knex, userId: string): Promise<number> {
  const row: { count: number } | undefined = await db('ai_usage')
    .where({ userId, month: aiMonth() })
    .first('count');
  return row?.count ?? 0;
}

/**
 * Counts one "Gerar com IA" use, or refuses (402, `limit: 'ai'`) when the month's are gone. The
 * user row is locked so two requests can't both take the last one.
 */
export async function takeAiUse(db: Knex, userId: string): Promise<void> {
  await db.transaction(async (trx) => {
    await trx('users').where({ id: userId }).forUpdate().first('id');
    const plan = await readUserPlan(trx, userId);
    if (plan.maxAiPerMonth === null) return;
    const used = await readAiUsage(trx, userId);
    if (used >= plan.maxAiPerMonth)
      throw new PlanLimitException('ai', plan.maxAiPerMonth);
    await trx('ai_usage')
      .insert({ userId, month: aiMonth(), count: 1 })
      .onConflict(['userId', 'month'])
      .merge({ count: trx.raw('"ai_usage"."count" + 1') });
  });
}
