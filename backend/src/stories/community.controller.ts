import { Controller, Get } from '@nestjs/common';
import type { CommunityStory } from './story.js';
import { StoriesService } from './stories.service.js';

/** Everyone's public stories, for signed-in adventurers to discover. */
@Controller('community')
export class CommunityController {
  constructor(private readonly stories: StoriesService) {}

  @Get()
  list(): Promise<CommunityStory[]> {
    return this.stories.community();
  }
}
