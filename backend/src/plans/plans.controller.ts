import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Public } from '../auth/decorators.js';
import type { User } from '../users/user.js';
import type { Plan } from './plan.js';
import { PlansService, type CurrentPlan } from './plans.service.js';

/** Every plan with its price, for the plans page and the checkout: no session needed. */
@Public()
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  list(): Promise<Plan[]> {
    return this.plans.list();
  }
}

/** The signed-in adventurer's plan. */
@Controller('plan')
export class PlanController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  async get(@CurrentUser() me: User): Promise<CurrentPlan> {
    return this.plans.current(me.id);
  }
}
