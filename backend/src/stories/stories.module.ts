import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { GeoModule } from '../geo/geo.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { CommunityController } from './community.controller.js';
import { InternalStoriesController } from './internal-stories.controller.js';
import { PublicCommunityController } from './public-community.controller.js';
import { PublicStoriesController } from './public-stories.controller.js';
import { StoriesController } from './stories.controller.js';
import { StoriesService } from './stories.service.js';

@Module({
  imports: [AuthModule, StorageModule, GeoModule],
  controllers: [
    StoriesController,
    PublicStoriesController,
    CommunityController,
    PublicCommunityController,
    InternalStoriesController,
  ],
  providers: [StoriesService],
  exports: [StoriesService],
})
export class StoriesModule {}
