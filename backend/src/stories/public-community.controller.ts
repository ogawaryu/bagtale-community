import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../auth/decorators.js';
import type { CommunityStory } from './story.js';
import { StoriesService } from './stories.service.js';

/** How many stories the landing page asks for, and the most a page may have. */
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 24;
/** The longest search kept. */
const MAX_SEARCH = 80;

/**
 * The public stories for the landing page, newest first, read without a session: the same cards
 * as the signed-in Comunidade (no e-mail, no ids). `offset` pages through all of them (its
 * /explorar loads more as you go), `q` searches titles, destinations, stops and authors and `sort=views` puts the
 * most viewed first.
 */
@Public()
@Controller('public/community')
export class PublicCommunityController {
  constructor(private readonly stories: StoriesService) {}

  @Get()
  list(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('q') q?: string,
    @Query('sort') sort?: string,
  ): Promise<CommunityStory[]> {
    const wanted = Number.parseInt(limit ?? '', 10);
    const skip = Number.parseInt(offset ?? '', 10);
    const search = typeof q === 'string' ? q.trim().slice(0, MAX_SEARCH) : '';
    return this.stories.community({
      limit: Number.isFinite(wanted)
        ? Math.min(Math.max(wanted, 1), MAX_LIMIT)
        : DEFAULT_LIMIT,
      offset: Number.isFinite(skip) ? Math.min(Math.max(skip, 0), 100_000) : 0,
      search: search || undefined,
      sort: sort === 'views' ? 'views' : 'recent',
    });
  }
}
