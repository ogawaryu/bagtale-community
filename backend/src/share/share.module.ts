import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { ShareController } from './share.controller.js';
import { ShareService } from './share.service.js';
import { SitemapController } from './sitemap.controller.js';

@Module({
  imports: [StorageModule],
  controllers: [ShareController, SitemapController],
  providers: [ShareService],
})
export class ShareModule {}
