import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import sharp from 'sharp';
import { t } from '../i18n/locale.js';
import { KNEX } from '../database/knex.js';
import { Storage } from '../storage/storage.js';
import {
  excerpt,
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  type Point,
  type SharePage,
  shareMapUrl,
} from './share-page.js';
import { WATERMARK_PNG, WATERMARK_WIDTH } from './watermark.js';

const DESCRIPTION_LENGTH = 160;
/** Pictures kept in memory: previews come in bursts when a link goes around a group. */
const CACHE_SIZE = 100;
const CACHE_MS = 10 * 60 * 1000;

interface ShareStory {
  id: string;
  title: string;
  slug: string;
  visibility: 'friends' | 'public';
  updatedAt: Date;
  publishedAt: Date | null;
  authorName: string;
  /** The author's plan stamps "Bagtale" on the picture. */
  branding: boolean;
}

/**
 * What a shared story's link preview shows. Never counts a view, and a friends-only story shows
 * only that it exists: its title, text and pictures are for people signed in.
 */
@Injectable()
export class ShareService {
  private readonly logger = new Logger(ShareService.name);
  private readonly appUrl: string;
  private readonly apiUrl: string;
  private readonly mapboxToken: string | undefined;
  private readonly images = new Map<string, { at: number; image: Buffer }>();

  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly storage: Storage,
    config: ConfigService,
  ) {
    this.appUrl = (
      config.get<string>('APP_URL') ?? 'http://localhost:5173'
    ).replace(/\/$/, '');
    this.apiUrl = (
      config.get<string>('API_PUBLIC_URL') ?? 'http://localhost:3000'
    ).replace(/\/$/, '');
    this.mapboxToken =
      config.get<string>('MAPBOX_TOKEN') ||
      config.get<string>('VITE_MAPBOX_TOKEN');
  }

  /** The preview of /h/<slug>; an unknown, private or hidden story gives a generic one. */
  async page(slug: string): Promise<SharePage> {
    const url = `${this.appUrl}/h/${encodeURIComponent(slug)}`;
    const story = await this.story(slug);
    if (!story)
      return {
        title: 'Bagtale',
        description: t(
          'Toda mochila carrega uma história: viagens reais contadas como um RPG.',
          'Every backpack carries a story: real trips told as an RPG.',
        ),
        url,
        image: null,
      };
    if (story.visibility === 'friends')
      return {
        title: t(
          `Uma aventura de ${story.authorName} no Bagtale`,
          `An adventure by ${story.authorName} on Bagtale`,
        ),
        description: t(
          'História só para quem tem conta: entre no Bagtale para assistir.',
          'A story for signed-in people only: sign in to Bagtale to watch it.',
        ),
        url,
        image: null,
      };
    const slides: Array<{
      text: string;
      country: string | null;
      lng: number;
      lat: number;
    }> = await this.db('slides')
      .where({ storyId: story.id })
      .orderBy('position')
      .select('text', 'country', 'lng', 'lat');
    const countries = [
      ...new Set(slides.map((slide) => slide.country).filter(Boolean)),
    ];
    const stops =
      slides.length === 1
        ? t('1 parada', '1 stop')
        : t(`${slides.length} paradas`, `${slides.length} stops`);
    const first = slides.find((slide) => slide.text.trim())?.text;
    const description = first
      ? excerpt(first, DESCRIPTION_LENGTH)
      : `${stops}${countries.length ? `${t(' por ', ' through ')}${countries.join(', ')}` : ''}.`;
    const hasImage =
      slides.length > 0 &&
      (this.mapboxToken || (await this.firstPhoto(story.id)));
    // image() draws the map with Mapbox, or falls back to the first photo.
    const imageAlt = this.mapboxToken
      ? t(
          `Mapa da aventura "${story.title}" com ${stops}`,
          `Map of the adventure "${story.title}" with ${stops}`,
        )
      : t(
          `Foto da aventura "${story.title}"`,
          `Photo of the adventure "${story.title}"`,
        );
    return {
      title: `${story.title} — ${story.authorName}`,
      description,
      url,
      // The version makes WhatsApp & co. fetch it again after the story changes.
      image: hasImage
        ? `${this.apiUrl}/public/share/h/${encodeURIComponent(slug)}/image.jpg?v=${story.updatedAt.getTime()}${story.branding ? 'b' : ''}`
        : null,
      imageAlt: hasImage ? imageAlt : undefined,
      article: {
        author: story.authorName,
        publishedAt: story.publishedAt,
        updatedAt: story.updatedAt,
      },
    };
  }

  /** The preview's 1200×630 JPEG: the story's map, or its first photo without Mapbox. */
  async image(slug: string): Promise<Buffer> {
    const story = await this.story(slug);
    if (!story || story.visibility !== 'public') throw new NotFoundException();
    const cacheKey = `${story.id}:${story.updatedAt.getTime()}:${story.branding}`;
    const cached = this.images.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.image;

    const points: Point[] = await this.db('slides')
      .where({ storyId: story.id })
      .orderBy('position')
      .select('lng', 'lat');
    const source =
      (this.mapboxToken &&
        (await this.download(shareMapUrl(points, this.mapboxToken)))) ||
      (await this.download(await this.firstPhoto(story.id)));
    if (!source) throw new NotFoundException();
    const pipeline = sharp(source).resize(IMAGE_WIDTH, IMAGE_HEIGHT, {
      fit: 'cover',
    });
    const image = await (
      story.branding
        ? sharp(await pipeline.png().toBuffer()).composite([
            {
              input: WATERMARK_PNG,
              left: IMAGE_WIDTH - WATERMARK_WIDTH - 24,
              // Top right: the bottom right has Mapbox's attribution.
              top: 24,
            },
          ])
        : pipeline
    )
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();

    if (this.images.size >= CACHE_SIZE)
      this.images.delete(this.images.keys().next().value!);
    this.images.set(cacheKey, { at: Date.now(), image });
    return image;
  }

  private story(slug: string): Promise<ShareStory | undefined> {
    return this.db('stories')
      .join('users', 'users.id', 'stories.userId')
      .where({ 'stories.slug': slug })
      .whereIn('stories.visibility', ['friends', 'public'])
      .whereNull('stories.hiddenAt')
      .join('plans', 'plans.id', 'users.planId')
      .select(
        'stories.id',
        'stories.title',
        'stories.slug',
        'stories.visibility',
        'stories.updatedAt',
        'stories.publishedAt',
        'users.name as authorName',
        'plans.branding',
      )
      .first<ShareStory | undefined>();
  }

  private async firstPhoto(storyId: string): Promise<string | null> {
    const row: { key: string } | undefined = await this.db('slide_photos')
      .join('slides', 'slides.id', 'slide_photos.slideId')
      .where({ 'slides.storyId': storyId })
      .orderBy([
        { column: 'slides.position' },
        { column: 'slide_photos.position' },
      ])
      .first('slide_photos.key');
    return row ? this.storage.url(row.key) : null;
  }

  private async download(url: string | null): Promise<Buffer | null> {
    if (!url) return null;
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      // Never log the address: Mapbox's has the token.
      this.logger.warn(
        `Share picture unavailable: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
