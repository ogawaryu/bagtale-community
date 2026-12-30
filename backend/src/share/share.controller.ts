import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/decorators.js';
import { renderSharePage } from './share-page.js';
import { ShareService } from './share.service.js';

/**
 * Link previews of shared stories, for robots that don't run the app (see share-page.ts):
 * the frontend's Caddyfile rewrites their /h/<slug> on the app's domain to /public/share/h/<slug>.
 */
@Public()
@Controller('public/share/h')
export class ShareController {
  constructor(private readonly share: ShareService) {}

  @Get(':slug')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  async page(@Param('slug') slug: string): Promise<string> {
    return renderSharePage(await this.share.page(slug));
  }

  @Get(':slug/image.jpg')
  async image(
    @Param('slug') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.share.image(slug);
    response
      .type('image/jpeg')
      .set('Cache-Control', 'public, max-age=86400')
      .send(image);
  }
}
