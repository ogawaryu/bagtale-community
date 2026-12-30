import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StoriesModule } from '../stories/stories.module.js';
import {
  ProfileController,
  PublicProfilesController,
} from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';

@Module({
  imports: [AuthModule, StoriesModule],
  controllers: [PublicProfilesController, ProfileController],
  providers: [ProfilesService],
})
export class ProfilesModule {}
