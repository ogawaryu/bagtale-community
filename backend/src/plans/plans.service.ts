import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../database/knex.js';
import { GeoLimits } from '../geo/geo.limits.js';
import {
  listPlans,
  readAiUsage,
  readUsage,
  readUserPlan,
  type Plan,
  type Usage,
} from './plan.js';

export type CurrentPlan = {
  plan: Plan;
  usage: Usage & { searchesToday: number; aiThisMonth: number };
  overLimit: boolean;
};

@Injectable()
export class PlansService {
  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly geoLimits: GeoLimits,
  ) {}

  list(): Promise<Plan[]> {
    return listPlans(this.db);
  }

  async current(userId: string): Promise<CurrentPlan> {
    const [plan, usage, searchesToday, aiThisMonth] = await Promise.all([
      readUserPlan(this.db, userId),
      readUsage(this.db, userId),
      this.geoLimits.usedToday(userId),
      readAiUsage(this.db, userId),
    ]);
    return {
      plan,
      usage: { ...usage, searchesToday, aiThisMonth },
      overLimit: usage.stories > plan.maxStories,
    };
  }
}
