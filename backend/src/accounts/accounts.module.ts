import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { StoriesModule } from '../stories/stories.module.js';
import {
  AccountsController,
  InternalAccountsController,
} from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

@Module({
  imports: [AuthModule, StoriesModule, StorageModule],
  controllers: [AccountsController, InternalAccountsController],
  providers: [AccountsService],
})
export class AccountsModule {}
