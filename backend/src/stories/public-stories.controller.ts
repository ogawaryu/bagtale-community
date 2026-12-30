import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { Public } from '../auth/decorators.js';
import { readSessionCookie } from '../auth/session-cookie.js';
import { StoryReportDto } from './stories.dto.js';
import { StoriesService } from './stories.service.js';

/** Reports allowed per address in the window (in memory: one backend process). */
const MAX_REPORTS = 10;
const REPORT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Published stories by link. No session needed, but one is read when sent: "friends" need it.
 * Each person who opens a story counts once in its views. "Denunciar" reports one to moderation.
 */
@Public()
@Controller('public/stories')
export class PublicStoriesController {
  private readonly reports = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    private readonly stories: StoriesService,
    private readonly auth: AuthService,
  ) {}

  @Get(':slug')
  async get(@Param('slug') slug: string, @Req() request: Request) {
    const { viewer, visitor } = await this.who(request);
    return this.stories.publicBySlug(slug, viewer, visitor);
  }

  @Post(':slug/report')
  @HttpCode(204)
  async report(
    @Param('slug') slug: string,
    @Body() body: StoryReportDto,
    @Req() request: Request,
  ): Promise<void> {
    this.limitReports(request.ip ?? 'unknown');
    const { viewer, visitor } = await this.who(request);
    await this.stories.report(slug, viewer, visitor, body);
  }

  private async who(request: Request) {
    const token = readSessionCookie(request);
    const viewer = token ? await this.auth.authenticate(token) : null;
    // Visitors without an account count once per address and browser; only a hash is kept.
    const visitor = `anon:${createHash('sha256')
      .update(`${request.ip ?? ''}|${request.headers['user-agent'] ?? ''}`)
      .digest('hex')
      .slice(0, 40)}`;
    return { viewer, visitor };
  }

  private limitReports(address: string, now = Date.now()) {
    const entry = this.reports.get(address);
    const current =
      entry && entry.resetAt > now
        ? entry
        : { count: 0, resetAt: now + REPORT_WINDOW_MS };
    if (current.count >= MAX_REPORTS)
      throw new HttpException(
        'Muitas denúncias enviadas daqui. Tente de novo mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    current.count += 1;
    this.reports.set(address, current);
  }
}
