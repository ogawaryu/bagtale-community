import { Controller, Get, Inject, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import { CurrentUser } from '../auth/decorators.js';
import { KNEX } from '../database/knex.js';
import { readUserPlan } from '../plans/plan.js';
import type { User } from '../users/user.js';
import { GeoReverseDto, GeoSearchDto } from './geo.dto.js';
import { GeoLimits } from './geo.limits.js';
import { GeoService, type Place } from './geo.service.js';

/**
 * Address search for the story editor, signed in only. Each search (a session of keystrokes)
 * counts toward the plan's searches a day; naming a new slide's place counts as one too.
 */
@Controller('geo')
export class GeoController {
  constructor(
    private readonly geo: GeoService,
    private readonly limits: GeoLimits,
    @Inject(KNEX) private readonly db: Knex,
  ) {}

  @Get('search')
  async search(
    @CurrentUser() me: User,
    @Query() query: GeoSearchDto,
    @Req() request: Request,
  ): Promise<Place[]> {
    const plan = await readUserPlan(this.db, me.id);
    await this.limits.take(me, plan, query.session, request.ip ?? 'unknown');
    const near =
      query.lng !== undefined && query.lat !== undefined
        ? { lng: query.lng, lat: query.lat }
        : null;
    return this.geo.search(query.q.trim(), near);
  }

  @Get('reverse')
  async reverse(
    @CurrentUser() me: User,
    @Query() query: GeoReverseDto,
    @Req() request: Request,
  ): Promise<{ name: string | null }> {
    const plan = await readUserPlan(this.db, me.id);
    await this.limits.take(me, plan, randomUUID(), request.ip ?? 'unknown');
    return { name: await this.geo.placeName(query) };
  }
}
