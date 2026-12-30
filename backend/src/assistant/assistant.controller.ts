import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { CurrentUser } from '../auth/decorators.js';
import { KNEX } from '../database/knex.js';
import { takeAiUse } from '../plans/plan.js';
import type { StoryRow } from '../stories/story.js';
import type { User } from '../users/user.js';
import { MAX_PROFILE_STORIES } from './assistant.constants.js';
import {
  AssistantFeedbackDto,
  SlideDraftDto,
  StoryTitleDraftDto,
} from './assistant.dto.js';
import { AssistantQueue, type JobStatus } from './assistant.queue.js';
import { AssistantStore } from './assistant.store.js';

/**
 * Helps write a story: drafts a slide's text from its title and three guided answers, or suggests
 * the story's title from three answers about the trip. Each call
 * goes into a queue (202 with a job id) and the app polls `GET /assistant/jobs/:id` for the result,
 * then tells what the person did with it (`POST /assistant/jobs/:id/feedback`), for the admin API.
 */
@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly queue: AssistantQueue,
    private readonly store: AssistantStore,
    @Inject(KNEX) private readonly db: Knex,
  ) {}

  @Post('slide')
  @HttpCode(202)
  async slide(
    @CurrentUser() me: User,
    @Body() body: SlideDraftDto,
  ): Promise<{ jobId: string }> {
    await takeAiUse(this.db, me.id);
    return { jobId: await this.queue.add(me, { kind: 'slide', input: body }) };
  }

  @Post('title')
  @HttpCode(202)
  async title(
    @CurrentUser() me: User,
    @Body() body: StoryTitleDraftDto,
  ): Promise<{ jobId: string }> {
    return { jobId: await this.queue.add(me, { kind: 'title', input: body }) };
  }

  /** A title and description for the adventurer's own page, from their newest stories. */
  @Post('profile')
  @HttpCode(202)
  async profile(@CurrentUser() me: User): Promise<{ jobId: string }> {
    const stories = await this.db('stories')
      .where({ userId: me.id })
      .orderBy('updatedAt', 'desc')
      .limit(MAX_PROFILE_STORIES)
      .select<Array<{ title: string; trip: StoryRow['trip'] }>>(
        'title',
        'trip',
      );
    return {
      jobId: await this.queue.add(me, {
        kind: 'profile',
        input: {
          name: me.name,
          stories: stories.map(({ title, trip }) => ({
            title,
            ...trip,
          })),
        },
      }),
    };
  }

  @Get('jobs/:id')
  job(@CurrentUser() me: User, @Param('id') id: string): Promise<JobStatus> {
    return this.queue.status(me, id);
  }

  /** Whether the suggestion was used, edited or thrown away; only for the user's own job. */
  @Post('jobs/:id/feedback')
  @HttpCode(204)
  async feedback(
    @CurrentUser() me: User,
    @Param('id') id: string,
    @Body() body: AssistantFeedbackDto,
  ): Promise<void> {
    if (
      !(await this.queue.owns(me, id)) ||
      !(await this.store.outcome(id, body.outcome))
    )
      throw new NotFoundException('Pedido não encontrado.');
  }
}
