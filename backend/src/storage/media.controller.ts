import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { resolve, sep } from 'node:path';
import { Public } from '../auth/decorators.js';
import { uploadsDir } from './storage.js';

/** Only what the photo pipeline writes. */
const TYPES: Record<string, string> = { webp: 'image/webp' };

/**
 * Development only (STORAGE_DRIVER=local): serves the photos written to UPLOADS_DIR. In production
 * they come straight from the bucket (MEDIA_PUBLIC_URL) and this answers 404.
 */
@Public()
@Controller('media')
export class MediaController {
  private readonly root: string | null;

  constructor(config: ConfigService) {
    this.root =
      config.get<string>('STORAGE_DRIVER') === 's3' ? null : uploadsDir(config);
  }

  @Get('*path')
  get(@Param('path') path: string[] | string, @Res() response: Response) {
    const key = Array.isArray(path) ? path.join('/') : path;
    const type = TYPES[key.split('.').pop()?.toLowerCase() ?? ''];
    const file = this.root ? resolve(this.root, key) : null;
    if (!this.root || !file || !type || !file.startsWith(this.root + sep))
      throw new NotFoundException();
    response.type(type);
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.sendFile(file, (error) => {
      if (error && !response.headersSent) response.status(404).end();
    });
  }
}
