import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { KNEX } from '../database/knex.js';
import {
  assertEditable,
  assertRoom,
  PlanLimitException,
  readUsage,
  readUserPlan,
} from '../plans/plan.js';
import { GeoService } from '../geo/geo.service.js';
import { slugify } from '../slug.js';
import { PHOTOS_PER_SLIDE, processPhoto } from '../storage/photo.js';
import { Storage } from '../storage/storage.js';
import type { User } from '../users/user.js';
import type {
  SlideDto,
  StoryCreateDto,
  StoryReportDto,
  SlideTextDto,
  StoryTitleDto,
} from './stories.dto.js';
import {
  type CommunityStory,
  type MusicTheme,
  type StoryLayout,
  type SlidePhotoView,
  type PublicStory,
  type Published,
  type SlideRow,
  type StoryDetail,
  type StoryRow,
} from './story.js';

type Db = Knex | Knex.Transaction;

/** Slides looked up per open of the editor; the rest follow on the next ones. */
const MAX_LOCATE_AT_ONCE = 15;
/** Photos on a story's card (its small pile shows only these). */
const COVER_PHOTOS = 4;
/**
 * What the author gets of their stories: never the moderation columns (moderatedAt, hiddenAt…),
 * which the adventurer must never see.
 */
const STORY_COLUMNS = [
  'id',
  'userId',
  'title',
  'slug',
  'visibility',
  'trip',
  'views',
  'music',
  'layout',
  'publishedAt',
  'createdAt',
  'updatedAt',
] as const satisfies ReadonlyArray<keyof StoryRow>;
/** How much of the first slide a community card shows. */
const EXCERPT_LENGTH = 140;
type StoryListItem = StoryRow & {
  slideCount: number;
  /** The first photos of the story, in slide order, for its card. */
  coverPhotos: SlidePhotoView[];
  firstPoint: { lng: number; lat: number } | null;
  locked: boolean;
};

@Injectable()
export class StoriesService {
  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly storage: Storage,
    private readonly geo: GeoService,
  ) {}

  async list(userId: string): Promise<StoryListItem[]> {
    const [stories, plan, usage] = await Promise.all([
      this.db<StoryRow>('stories')
        .select(...STORY_COLUMNS)
        .where({ userId })
        .orderBy('updatedAt', 'desc'),
      readUserPlan(this.db, userId),
      readUsage(this.db, userId),
    ]);
    const ids = stories.map(({ id }) => id);
    const slides = ids.length
      ? await this.db<SlideRow>('slides')
          .select('storyId', 'position', 'lng', 'lat')
          .whereIn('storyId', ids)
          .orderBy('position', 'asc')
      : [];
    const byStory = new Map<
      string,
      Array<Pick<SlideRow, 'position' | 'lng' | 'lat'>>
    >();
    for (const slide of slides) {
      const found = byStory.get(slide.storyId) ?? [];
      found.push(slide);
      byStory.set(slide.storyId, found);
    }
    const covers = await this.coverPhotosOf(ids);
    return stories.map((story) => {
      const ownSlides = byStory.get(story.id) ?? [];
      const first = ownSlides[0];
      return {
        ...story,
        slideCount: ownSlides.length,
        coverPhotos: covers.get(story.id) ?? [],
        firstPoint: first ? { lng: first.lng, lat: first.lat } : null,
        locked: usage.stories > plan.maxStories,
      };
    });
  }

  async create(userId: string, body: StoryCreateDto): Promise<StoryDetail> {
    const id = randomUUID();
    const trip = {
      destination: body.trip.destination.trim(),
      highlight: body.trip.highlight.trim(),
      special: body.trip.special.trim(),
    };
    await this.db.transaction(async (trx) => {
      await assertRoom(trx, userId, 'stories');
      await trx('stories').insert({
        id,
        userId,
        title: body.title.trim(),
        trip: JSON.stringify(trip),
      });
    });
    return this.get(userId, id);
  }

  async get(userId: string, id: string): Promise<StoryDetail> {
    const story = await this.owned(this.db, userId, id);
    await this.locateSlides(id);
    const [slides, plan, usage] = await Promise.all([
      this.db<SlideRow>('slides').where({ storyId: id }).orderBy('position'),
      readUserPlan(this.db, userId),
      readUsage(this.db, userId),
    ]);
    const photos = await this.photosOf(slides.map((slide) => slide.id));
    return {
      ...story,
      slides: slides.map((slide) => ({
        ...slide,
        photos: photos.get(slide.id) ?? [],
      })),
      locked: usage.stories > plan.maxStories,
    };
  }

  async update(
    user: Pick<User, 'id'>,
    id: string,
    body: StoryTitleDto,
  ): Promise<StoryDetail> {
    await this.edit(user, id, async (trx) => {
      await trx('stories').where({ id }).update({
        title: body.title.trim(),
        updatedAt: trx.fn.now(),
        contentUpdatedAt: trx.fn.now(),
      });
    });
    return this.get(user.id, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    // The rows go with the story (cascade); their files are removed after.
    const slides: Array<{ id: string }> = await this.db('slides')
      .join('stories', 'stories.id', 'slides.storyId')
      .where({ 'stories.id': id, 'stories.userId': userId })
      .select('slides.id');
    const keys = await this.photoKeys(
      this.db,
      slides.map((slide) => slide.id),
    );
    const deleted = await this.db('stories').where({ id, userId }).delete();
    if (!deleted) this.notFound();
    await this.storage.remove(keys);
  }

  /** Compresses the photo and adds it to the slide (at most three). */
  async addPhoto(
    user: Pick<User, 'id'>,
    storyId: string,
    slideId: string,
    file: Buffer | undefined,
  ): Promise<StoryDetail> {
    if (!file?.length) throw new BadRequestException('Escolha uma foto.');
    const photo = await processPhoto(file);
    const key = `stories/${storyId}/${slideId}/${randomUUID()}.webp`;
    // Written first, so a row never points at a missing file; dropped again if the row fails.
    await this.storage.put(key, photo.data, 'image/webp');
    try {
      await this.edit(user, storyId, async (trx) => {
        const slide = await trx('slides')
          .where({ id: slideId, storyId })
          .forUpdate()
          .first('id');
        if (!slide) this.notFound('Slide não encontrado.');
        const taken: Array<{ position: number }> = await trx('slide_photos')
          .where({ slideId })
          .select('position');
        if (taken.length >= PHOTOS_PER_SLIDE)
          throw new BadRequestException(
            `Cada slide tem no máximo ${PHOTOS_PER_SLIDE} fotos.`,
          );
        // Photos already over the limit stay; only adding is capped.
        const plan = await readUserPlan(trx, user.id);
        const limit = Math.min(plan.maxPhotosPerSlide, PHOTOS_PER_SLIDE);
        if (taken.length >= limit)
          throw new PlanLimitException('photos', limit);
        await trx('slide_photos').insert({
          id: randomUUID(),
          slideId,
          position: Math.max(-1, ...taken.map((row) => row.position)) + 1,
          key,
          width: photo.width,
          height: photo.height,
          bytes: photo.bytes,
        });
        await this.touch(trx, storyId);
      });
    } catch (error) {
      await this.storage.remove([key]);
      throw error;
    }
    return this.get(user.id, storyId);
  }

  /** The story's author's id (for the admin API, which acts on any story); 404 if it's gone. */
  async ownerOf(storyId: string): Promise<string> {
    const story: { userId: string } | undefined = await this.db('stories')
      .where({ id: storyId })
      .first('userId');
    if (!story) this.notFound();
    return story.userId;
  }

  /** The admin API renames any story, as its author would. */
  async renameStory(
    storyId: string,
    body: StoryTitleDto,
  ): Promise<StoryDetail> {
    return this.update({ id: await this.ownerOf(storyId) }, storyId, body);
  }

  /** The admin API edits any slide's title, place and text; the pin and the answers stay. */
  async editSlideText(
    storyId: string,
    slideId: string,
    body: SlideTextDto,
  ): Promise<StoryDetail> {
    const owner = { id: await this.ownerOf(storyId) };
    const story = await this.get(owner.id, storyId);
    const slide = story.slides.find((item) => item.id === slideId);
    if (!slide) this.notFound('Slide não encontrado.');
    return this.updateSlide(owner, storyId, slideId, {
      ...body,
      lng: slide.lng,
      lat: slide.lat,
      answers: slide.answers ?? { experience: '', special: '' },
    });
  }

  /** The admin API adds a picture to any slide, within the author's plan. */
  async addPhotoAsAdmin(
    storyId: string,
    slideId: string,
    file: Buffer | undefined,
  ): Promise<StoryDetail> {
    const owner = { id: await this.ownerOf(storyId) };
    return this.addPhoto(owner, storyId, slideId, file);
  }

  /**
   * The admin API's "Trocar imagem": the slide's photos are replaced by this one. The new picture
   * is checked first, so a bad file leaves the old ones in place.
   */
  async replacePhotos(
    storyId: string,
    slideId: string,
    file: Buffer | undefined,
  ): Promise<StoryDetail> {
    if (!file?.length) throw new BadRequestException('Escolha uma foto.');
    await processPhoto(file);
    const owner = { id: await this.ownerOf(storyId) };
    const story = await this.get(owner.id, storyId);
    const slide = story.slides.find((item) => item.id === slideId);
    if (!slide) this.notFound('Slide não encontrado.');
    for (const photo of slide.photos)
      await this.removePhoto(owner, storyId, slideId, photo.id);
    return this.addPhoto(owner, storyId, slideId, file);
  }

  async removePhoto(
    user: Pick<User, 'id'>,
    storyId: string,
    slideId: string,
    photoId: string,
  ): Promise<StoryDetail> {
    let key = '';
    await this.edit(user, storyId, async (trx) => {
      const photo = await trx('slide_photos')
        .join('slides', 'slides.id', 'slide_photos.slideId')
        .where({
          'slide_photos.id': photoId,
          'slide_photos.slideId': slideId,
          'slides.storyId': storyId,
        })
        .first<{ key: string }>('slide_photos.key');
      if (!photo) this.notFound('Foto não encontrada.');
      key = photo.key;
      await trx('slide_photos').where({ id: photoId }).delete();
      await this.touch(trx, storyId);
    });
    await this.storage.remove([key]);
    return this.get(user.id, storyId);
  }

  async createSlide(
    user: Pick<User, 'id'>,
    storyId: string,
    body: SlideDto,
  ): Promise<StoryDetail> {
    await this.edit(user, storyId, async (trx, story) => {
      const [{ count }] = await trx('slides')
        .where({ storyId })
        .count<{ count: string }[]>({ count: '*' });
      const plan = await readUserPlan(trx, user.id);
      const position = Number(count);
      if (position >= plan.maxSlides)
        throw new PlanLimitException('slides', plan.maxSlides);
      await trx('slides').insert({
        id: randomUUID(),
        storyId,
        position,
        ...this.slideValues(body),
      });
      await this.touch(trx, story.id);
    });
    return this.get(user.id, storyId);
  }

  async updateSlide(
    user: Pick<User, 'id'>,
    storyId: string,
    slideId: string,
    body: SlideDto,
  ): Promise<StoryDetail> {
    await this.edit(user, storyId, async (trx, story) => {
      const updated = await trx('slides')
        .where({ id: slideId, storyId })
        .update(this.slideValues(body));
      if (!updated) this.notFound('Slide não encontrado.');
      await this.touch(trx, story.id);
    });
    return this.get(user.id, storyId);
  }

  async removeSlide(
    userId: string,
    storyId: string,
    slideId: string,
  ): Promise<StoryDetail> {
    let keys: string[] = [];
    await this.db.transaction(async (trx) => {
      await trx('users').where({ id: userId }).forUpdate().first('id');
      const story = await this.owned(trx, userId, storyId);
      const slide = await trx<SlideRow>('slides')
        .where({ id: slideId, storyId })
        .first();
      if (!slide) this.notFound('Slide não encontrado.');
      keys = await this.photoKeys(trx, [slideId]);
      await trx('slides').where({ id: slideId, storyId }).delete();
      await trx('slides')
        .where({ storyId })
        .andWhere('position', '>', slide.position)
        .increment('position', 1_000_000);
      await trx('slides')
        .where({ storyId })
        .andWhere('position', '>', 1_000_000 + slide.position)
        .decrement('position', 1_000_001);
      await this.touch(trx, story.id);
    });
    await this.storage.remove(keys);
    return this.get(userId, storyId);
  }

  async order(
    user: Pick<User, 'id'>,
    storyId: string,
    ids: string[],
  ): Promise<StoryDetail> {
    await this.edit(user, storyId, async (trx, story) => {
      const existing = await trx<SlideRow>('slides')
        .select('id')
        .where({ storyId });
      const existingIds = existing.map(({ id }) => id);
      if (
        ids.length !== existingIds.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !existingIds.includes(id))
      ) {
        throw new BadRequestException(
          'Informe todos os slides uma única vez para alterar a ordem.',
        );
      }
      await trx('slides').where({ storyId }).increment('position', 1_000_000);
      for (const [position, id] of ids.entries())
        await trx('slides').where({ storyId, id }).update({ position });
      await this.touch(trx, story.id);
    });
    return this.get(user.id, storyId);
  }

  /** The player's theme. */
  async setMusic(
    user: Pick<User, 'id'>,
    id: string,
    music: MusicTheme,
  ): Promise<StoryDetail> {
    await this.edit(user, id, async (trx) => {
      await trx('stories')
        .where({ id })
        .update({ music, updatedAt: trx.fn.now() });
    });
    return this.get(user.id, id);
  }

  /** How the player shows the story ("Visualização"). */
  async setLayout(
    user: Pick<User, 'id'>,
    id: string,
    layout: StoryLayout,
  ): Promise<StoryDetail> {
    await this.edit(user, id, async (trx) => {
      await trx('stories')
        .where({ id })
        .update({ layout, updatedAt: trx.fn.now() });
    });
    return this.get(user.id, id);
  }

  /** Publishes (or switches between friends and public), keeping the slug from the first time. */
  async publish(
    user: Pick<User, 'id'>,
    id: string,
    visibility: Published = 'public',
  ): Promise<{ slug: string }> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      let slug = '';
      try {
        await this.edit(user, id, async (trx, story) => {
          const slides = await trx<SlideRow>('slides')
            .where({ storyId: id })
            .select('text');
          if (slides.length < 1)
            throw new BadRequestException(
              'Adicione pelo menos um slide antes de publicar a história.',
            );
          if (slides.some((slide) => !slide.text.trim()))
            throw new BadRequestException(
              'Escreva o texto de todos os slides antes de publicar a história.',
            );
          slug = story.slug ?? slugify(story.title, 'aventura');
          await trx('stories')
            .where({ id })
            .update({
              slug,
              visibility,
              publishedAt: story.publishedAt ?? trx.fn.now(),
              updatedAt: trx.fn.now(),
            });
        });
        return { slug };
      } catch (error) {
        if (!this.isUniqueViolation(error) || attempt === 4) throw error;
      }
    }
    throw new Error('Não foi possível gerar um link único para a história.');
  }

  async unpublish(user: Pick<User, 'id'>, id: string): Promise<void> {
    await this.db.transaction(async (trx) => {
      await trx('users').where({ id: user.id }).forUpdate().first('id');
      await this.owned(trx, user.id, id);
      await trx('stories').where({ id }).update({
        visibility: 'private',
        updatedAt: trx.fn.now(),
      });
    });
  }

  /** A published story by its link; "friends" ones only for a signed-in `viewer`. */
  async publicBySlug(
    slug: string,
    viewer: Pick<User, 'id'> | null,
    visitor?: string,
  ): Promise<PublicStory> {
    const row = await this.db('stories')
      .join('users', 'users.id', 'stories.userId')
      .select(
        'stories.id',
        'stories.userId',
        'stories.title',
        'stories.slug',
        'stories.visibility',
        'stories.publishedAt',
        'stories.views',
        'users.name as authorName',
        'users.look as authorLook',
        'users.profileSlug as authorSlug',
        'stories.hiddenAt',
        'stories.music',
        'stories.layout',
        'plans.branding',
      )
      .join('plans', 'plans.id', 'users.planId')
      .where({ 'stories.slug': slug })
      .whereIn('stories.visibility', ['friends', 'public'])
      .first<{
        id: string;
        userId: string;
        title: string;
        slug: string;
        visibility: Published;
        publishedAt: Date | null;
        views: number;
        authorName: string;
        authorLook: User['look'];
        authorSlug: string;
        hiddenAt: Date | null;
        music: MusicTheme;
        layout: StoryLayout;
        branding: boolean;
      }>();
    // Hidden by moderation: gone for everyone but its author, who isn't told.
    if (!row || (row.hiddenAt && viewer?.id !== row.userId)) this.notFound();
    if (row.visibility === 'friends' && !viewer)
      throw new ForbiddenException(
        'Esta história é só para amigos: entre no Bagtale para ver.',
      );
    const who = viewer ? `user:${viewer.id}` : visitor;
    // This visit already counts in what the cover shows.
    const counted =
      who && viewer?.id !== row.userId
        ? await this.countView(row.id, who)
        : false;
    const rows = await this.db<SlideRow>('slides')
      .select(
        'id',
        'position',
        'title',
        'place',
        'lng',
        'lat',
        'text',
        'country',
        'countryCode',
        'region',
        'city',
      )
      .where({ storyId: row.id })
      .orderBy('position');
    const photos = await this.photosOf(rows.map((slide) => slide.id));
    // Slides go out without their ids, photos with only what the player needs.
    const slides = rows.map(({ id, ...slide }) => ({
      ...slide,
      photos: photos.get(id) ?? [],
    }));
    return {
      title: row.title,
      slug: row.slug,
      visibility: row.visibility,
      publishedAt: row.publishedAt,
      views: row.views + (counted ? 1 : 0),
      author: {
        name: row.authorName,
        look: row.authorLook,
        profileSlug: row.authorSlug,
      },
      branding: row.branding,
      music: row.music,
      layout: row.layout,
      slides,
    };
  }

  /**
   * "Denunciar": once per person and story (again only after a review resolved it), for a story
   * they can see. The author's own reports are ignored. Moderation reads them in the admin API.
   */
  async report(
    slug: string,
    viewer: Pick<User, 'id'> | null,
    visitor: string,
    body: StoryReportDto,
  ): Promise<void> {
    const story = await this.db('stories')
      .where({ slug })
      .whereIn('visibility', ['friends', 'public'])
      .whereNull('hiddenAt')
      .first<{ id: string; userId: string; visibility: Published } | undefined>(
        'id',
        'userId',
        'visibility',
      );
    if (!story || (story.visibility === 'friends' && !viewer)) this.notFound();
    if (viewer?.id === story.userId) return;
    const reporter = viewer ? `user:${viewer.id}` : visitor;
    const open = await this.db('story_reports')
      .where({ storyId: story.id, reporter })
      .first('id', 'resolvedAt');
    const values = {
      reason: body.reason,
      message: body.message?.trim() || null,
    };
    if (!open)
      await this.db('story_reports')
        .insert({ id: randomUUID(), storyId: story.id, reporter, ...values })
        .onConflict(['storyId', 'reporter'])
        .ignore();
    else if (open.resolvedAt)
      await this.db('story_reports')
        .where({ id: open.id })
        .update({ ...values, createdAt: this.db.fn.now(), resolvedAt: null });
  }

  /**
   * Public stories, newest first (or most viewed): everyone's for the community page, or one
   * author's. `search` matches the title, the destination, a stop's country, state or city, or
   * the author's name.
   */
  async community({
    userId,
    search,
    sort = 'recent',
    limit = 60,
    offset = 0,
  }: {
    userId?: string;
    search?: string;
    sort?: 'recent' | 'views';
    limit?: number;
    offset?: number;
  } = {}): Promise<CommunityStory[]> {
    const pattern = search && `%${fold(search).replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await this.db('stories')
      .join('users', 'users.id', 'stories.userId')
      .leftJoin('slides', 'slides.storyId', 'stories.id')
      .where({ 'stories.visibility': 'public' })
      .whereNull('stories.hiddenAt')
      .modify((query) => {
        if (userId) query.where({ 'stories.userId': userId });
        if (pattern)
          query.where((match) =>
            match
              .whereRaw(`${folded('stories.title')} LIKE ?`, [pattern])
              .orWhereRaw(
                `${folded("(stories.trip->>'destination')")} LIKE ?`,
                [pattern],
              )
              .orWhereRaw(`${folded('users.name')} LIKE ?`, [pattern])
              // A stop's country, state or city; a subquery, so the slide count stays whole.
              .orWhereExists((stops) =>
                stops
                  .select(this.db.raw('1'))
                  .from('slides as stop')
                  .whereRaw('stop."storyId" = stories.id')
                  .where((place) =>
                    place
                      .whereRaw(`${folded('stop.country')} LIKE ?`, [pattern])
                      .orWhereRaw(`${folded('stop.region')} LIKE ?`, [pattern])
                      .orWhereRaw(`${folded('stop.city')} LIKE ?`, [pattern]),
                  ),
              ),
          );
      })
      .groupBy('stories.id', 'users.id')
      .orderBy([
        ...(sort === 'views'
          ? [{ column: 'stories.views', order: 'desc' as const }]
          : []),
        { column: 'stories.publishedAt', order: 'desc' },
        { column: 'stories.id' },
      ])
      .limit(limit)
      .offset(offset)
      .select(
        'stories.id',
        'stories.slug',
        'stories.title',
        'stories.trip',
        'stories.publishedAt',
        'stories.views',
        'users.name as authorName',
        'users.look as authorLook',
        'users.profileSlug as authorSlug',
      )
      .count<
        Array<{
          id: string;
          slug: string;
          title: string;
          trip: StoryRow['trip'];
          publishedAt: Date | null;
          views: number;
          authorName: string;
          authorLook: User['look'];
          authorSlug: string;
          slideCount: string;
        }>
      >({ slideCount: 'slides.id' });
    const ids = rows.map((row) => row.id);
    const [covers, excerpts] = await Promise.all([
      this.coverPhotosOf(ids),
      this.excerptsOf(ids),
    ]);
    return rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      coverPhotos: covers.get(row.id) ?? [],
      destination: row.trip?.destination ?? null,
      excerpt: excerpts.get(row.id) ?? null,
      publishedAt: row.publishedAt,
      views: row.views,
      slideCount: Number(row.slideCount),
      author: {
        name: row.authorName,
        look: row.authorLook,
        profileSlug: row.authorSlug,
      },
    }));
  }

  /** Each story's first slide text, cut to a card's length. */
  private async excerptsOf(storyIds: string[]): Promise<Map<string, string>> {
    if (!storyIds.length) return new Map();
    const firsts: Array<{ storyId: string; text: string }> = await this.db(
      'slides',
    )
      .whereIn('storyId', storyIds)
      .distinctOn('storyId')
      .orderBy([{ column: 'storyId' }, { column: 'position' }])
      .select('storyId', 'text');
    return new Map(
      firsts
        .filter((slide) => slide.text.trim())
        .map((slide) => [slide.storyId, excerpt(slide.text)]),
    );
  }

  /** Counts a person once per story; true when this was their first time. */
  private async countView(storyId: string, viewer: string): Promise<boolean> {
    return this.db.transaction(async (trx) => {
      const inserted = await trx('story_views')
        .insert({ storyId, viewer })
        .onConflict(['storyId', 'viewer'])
        .ignore()
        .returning('storyId');
      if (!inserted.length) return false;
      await trx('stories').where({ id: storyId }).increment('views', 1);
      return true;
    });
  }

  private async edit(
    user: Pick<User, 'id'>,
    id: string,
    mutation: (trx: Knex.Transaction, story: StoryRow) => Promise<void>,
  ): Promise<void> {
    await this.db.transaction(async (trx) => {
      await trx('users').where({ id: user.id }).forUpdate().first('id');
      const story = await this.owned(trx, user.id, id);
      await assertEditable(trx, user, story);
      await mutation(trx, story);
    });
  }

  /**
   * Fills in the country, state and city of the story's slides not yet looked up, or whose pin
   * moved since. Best effort: a failed lookup leaves the slide as it was, to try next time.
   */
  private async locateSlides(storyId: string): Promise<void> {
    const pending: Array<Pick<SlideRow, 'id' | 'lng' | 'lat'>> = await this.db(
      'slides',
    )
      .where({ storyId })
      .andWhere((query) =>
        query
          .whereNull('locatedLng')
          .orWhereRaw('"locatedLng" <> "lng"')
          .orWhereRaw('"locatedLat" <> "lat"'),
      )
      .limit(MAX_LOCATE_AT_ONCE)
      .select('id', 'lng', 'lat');
    await Promise.all(
      pending.map(async (slide) => {
        try {
          const found = await this.geo.locate(slide);
          await this.db('slides')
            .where({ id: slide.id, lng: slide.lng, lat: slide.lat })
            .update({
              country: found?.country ?? null,
              countryCode: found?.countryCode ?? null,
              region: found?.region ?? null,
              city: found?.city ?? null,
              locatedLng: slide.lng,
              locatedLat: slide.lat,
            });
        } catch {
          // Mapbox down or unconfigured: the next open tries again.
        }
      }),
    );
  }

  /** Each story's first photos (slide order, then photo order), at most COVER_PHOTOS. */
  private async coverPhotosOf(
    storyIds: string[],
  ): Promise<Map<string, SlidePhotoView[]>> {
    const byStory = new Map<string, SlidePhotoView[]>();
    if (storyIds.length === 0) return byStory;
    const rows: Array<{
      id: string;
      storyId: string;
      key: string;
      width: number;
      height: number;
    }> = await this.db('slide_photos')
      .join('slides', 'slides.id', 'slide_photos.slideId')
      .whereIn('slides.storyId', storyIds)
      .orderBy([
        { column: 'slides.position' },
        { column: 'slide_photos.position' },
      ])
      .select(
        'slide_photos.id',
        'slides.storyId',
        'slide_photos.key',
        'slide_photos.width',
        'slide_photos.height',
      );
    for (const row of rows) {
      const list = byStory.get(row.storyId) ?? [];
      if (list.length >= COVER_PHOTOS) continue;
      list.push({
        id: row.id,
        url: this.storage.url(row.key),
        width: row.width,
        height: row.height,
      });
      byStory.set(row.storyId, list);
    }
    return byStory;
  }

  /** Each slide's photos, in order, as the app loads them. */
  private async photosOf(
    slideIds: string[],
  ): Promise<Map<string, SlidePhotoView[]>> {
    const bySlide = new Map<string, SlidePhotoView[]>();
    if (slideIds.length === 0) return bySlide;
    const rows: Array<{
      id: string;
      slideId: string;
      key: string;
      width: number;
      height: number;
    }> = await this.db('slide_photos')
      .whereIn('slideId', slideIds)
      .orderBy('position')
      .select('id', 'slideId', 'key', 'width', 'height');
    for (const row of rows) {
      const list = bySlide.get(row.slideId) ?? [];
      list.push({
        id: row.id,
        url: this.storage.url(row.key),
        width: row.width,
        height: row.height,
      });
      bySlide.set(row.slideId, list);
    }
    return bySlide;
  }

  /** The storage keys of some slides' photos. */
  /** Every photo file of the user's stories, to remove once their account is gone. */
  async photoKeysOfUser(userId: string): Promise<string[]> {
    const rows: Array<{ key: string }> = await this.db('slide_photos')
      .join('slides', 'slides.id', 'slide_photos.slideId')
      .join('stories', 'stories.id', 'slides.storyId')
      .where({ 'stories.userId': userId })
      .select('slide_photos.key');
    return rows.map((row) => row.key);
  }

  private async photoKeys(db: Db, slideIds: string[]): Promise<string[]> {
    if (slideIds.length === 0) return [];
    const rows: Array<{ key: string }> = await db('slide_photos')
      .whereIn('slideId', slideIds)
      .select('key');
    return rows.map((row) => row.key);
  }

  private async owned(db: Db, userId: string, id: string): Promise<StoryRow> {
    const story = await db<StoryRow>('stories')
      .where({ id, userId })
      .first(...STORY_COLUMNS);
    if (!story) this.notFound();
    return story;
  }

  private slideValues(body: SlideDto) {
    return {
      title: body.title.trim(),
      place: body.place?.trim() || null,
      lng: body.lng,
      lat: body.lat,
      text: body.text.trim(),
      answers: JSON.stringify({
        experience: body.answers.experience.trim(),
        special: body.answers.special.trim(),
      }),
    };
  }

  /** A change to what the story shows: it also goes back to the moderation queue. */
  private touch(db: Db, storyId: string): Promise<number> {
    return db('stories')
      .where({ id: storyId })
      .update({ updatedAt: db.fn.now(), contentUpdatedAt: db.fn.now() });
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    );
  }

  private notFound(message = 'História não encontrada.'): never {
    throw new NotFoundException(message);
  }
}

/** Accented letters PostgreSQL folds for a search, and what they become. */
const ACCENTED = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const PLAIN = 'aaaaaeeeeiiiiooooouuuucn';

/** "Belém" → "belem": a search matches with or without accents. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** `fold` in SQL, for a column (without the unaccent extension). */
function folded(column: string): string {
  return `translate(lower(${column}), '${ACCENTED}', '${PLAIN}')`;
}

/** Up to `EXCERPT_LENGTH` characters, cut at a word with an ellipsis. */
function excerpt(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= EXCERPT_LENGTH) return clean;
  const cut = clean.slice(0, EXCERPT_LENGTH - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
