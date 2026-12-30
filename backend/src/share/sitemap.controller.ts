import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { Public } from '../auth/decorators.js';
import { KNEX } from '../database/knex.js';

/** The most URLs one sitemap file may hold (sitemaps.org). */
const MAX_URLS = 50_000;

function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function entry(loc: string, lastmod: Date | null): string {
  const date = lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : '';
  return `<url><loc>${escape(loc)}</loc>${date}</url>`;
}

/**
 * The app's pages search engines may list: every public story (/h/<slug>) and the page of each
 * adventurer with one (/p/<slug>), the same ones Explorar shows. The frontend's Caddyfile
 * serves it as /sitemap.xml.
 */
@Public()
@Controller('public/sitemap.xml')
export class SitemapController {
  private readonly appUrl: string;

  constructor(
    @Inject(KNEX) private readonly db: Knex,
    config: ConfigService,
  ) {
    this.appUrl = (
      config.get<string>('APP_URL') ?? 'http://localhost:5173'
    ).replace(/\/$/, '');
  }

  @Get()
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  async sitemap(): Promise<string> {
    const stories: {
      slug: string;
      updatedAt: Date;
      profileSlug: string | null;
    }[] = await this.db('stories')
      .join('users', 'users.id', 'stories.userId')
      .where({ 'stories.visibility': 'public' })
      .whereNull('stories.hiddenAt')
      .orderBy('stories.publishedAt', 'desc')
      .limit(MAX_URLS)
      .select('stories.slug', 'stories.updatedAt', 'users.profileSlug');

    // Each adventurer's page changes when one of their stories does.
    const profiles = new Map<string, Date>();
    for (const story of stories) {
      if (!story.profileSlug) continue;
      const last = profiles.get(story.profileSlug);
      if (!last || story.updatedAt > last)
        profiles.set(story.profileSlug, story.updatedAt);
    }

    const urls = [
      ...stories.map((story) =>
        entry(
          `${this.appUrl}/h/${encodeURIComponent(story.slug)}`,
          story.updatedAt,
        ),
      ),
      ...[...profiles].map(([slug, updatedAt]) =>
        entry(`${this.appUrl}/p/${encodeURIComponent(slug)}`, updatedAt),
      ),
    ].slice(0, MAX_URLS);

    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
  }
}
