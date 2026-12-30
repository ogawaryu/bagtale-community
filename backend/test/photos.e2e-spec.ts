import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { confirmSignup } from './confirm.js';
import { lowerLimits } from './limits.js';

// Photos go to a temporary folder (the local driver), removed at the end.
const uploads = mkdtempSync(join(tmpdir(), 'adventure-uploads-'));
process.env.STORAGE_DRIVER = 'local';
process.env.UPLOADS_DIR = uploads;
process.env.MEDIA_PUBLIC_URL = 'http://media.test';

const TRIP = {
  destination: 'Condado',
  highlight: 'a festa',
  special: 'a comida',
};

describe('Slide photos (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;
  let restoreLimits: () => Promise<void>;
  let big: Buffer;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    http = request(app.getHttpServer());
    db = app.get(KNEX);
    restoreLimits = await lowerLimits(db);
    big = await sharp({
      create: { width: 2400, height: 1600, channels: 3, background: '#38bdf8' },
    })
      .jpeg()
      .toBuffer();
  });

  afterAll(async () => {
    await restoreLimits();
    await app.close();
    rmSync(uploads, { recursive: true, force: true });
  });

  async function signup(name: string) {
    const response = await http
      .post('/auth/signup')
      .send({
        name,
        email: `${randomUUID()}@shire.test`,
        password: 'Adventure1!',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      })
      .expect(201);
    await confirmSignup(app, response);
    const cookie = ([] as string[])
      .concat(response.headers['set-cookie'] ?? [])[0]
      .split(';')[0];
    return { cookie, id: response.body.user.id as string };
  }

  it('compresses photos up to the limit per slide, serves them, and removes their files', async () => {
    const bilbo = await signup('Bilbo');
    const gollum = await signup('Gollum');
    const story = await http
      .post('/stories')
      .set('Cookie', bilbo.cookie)
      .send({ title: 'Lá e de volta', trip: TRIP })
      .expect(201);
    const storyId = story.body.id as string;
    const withSlide = await http
      .post(`/stories/${storyId}/slides`)
      .set('Cookie', bilbo.cookie)
      .send({
        title: 'Bolsão',
        lng: -46.6,
        lat: -23.5,
        text: 'Saí de casa.',
        answers: { experience: '', special: '' },
      })
      .expect(201);
    const slideId = withSlide.body.slides[0].id as string;
    const upload = (cookie: string, file: Buffer = big) =>
      http
        .post(`/stories/${storyId}/slides/${slideId}/photos`)
        .set('Cookie', cookie)
        .attach('photo', file, 'foto.jpg');

    await upload(gollum.cookie).expect(404);
    await upload(bilbo.cookie, Buffer.from('not a picture')).expect(400);
    const first = await upload(bilbo.cookie).expect(201);
    const [photo] = first.body.slides[0].photos as Array<{
      id: string;
      url: string;
      width: number;
      height: number;
    }>;
    expect(photo).toMatchObject({ width: 640, height: 480 });
    expect(photo.url).toMatch(
      new RegExp(
        `^http://media\\.test/stories/${storyId}/${slideId}/[0-9a-f-]+\\.webp$`,
      ),
    );
    const key = photo.url.replace('http://media.test/', '');
    expect(existsSync(join(uploads, key))).toBe(true);

    // Development serves the folder under /media.
    await http
      .get(`/media/${key}`)
      .expect(200)
      .expect('Content-Type', 'image/webp');
    await http.get('/media/../package.json').expect(404);

    // This limit takes one photo per slide; the refused one leaves no file behind.
    await upload(bilbo.cookie)
      .expect(402)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          limit: 'photos',
          message: expect.stringContaining('1 foto por slide'),
        }),
      );
    expect(
      readdirSync(join(uploads, 'stories', storyId, slideId)),
    ).toHaveLength(1);

    // The other plan takes three.
    await db('users').where({ id: bilbo.id }).update({ planId: 'pro' });
    await upload(bilbo.cookie).expect(201);
    await upload(bilbo.cookie).expect(201);
    await upload(bilbo.cookie)
      .expect(400)
      .expect(({ body }) =>
        expect(body.message).toContain('no máximo 3 fotos'),
      );
    // The refused one left no file behind.
    expect(
      await db('slide_photos')
        .where({ slideId })
        .count<{ count: string }[]>({ count: '*' }),
    ).toEqual([{ count: '3' }]);

    // Back on the lower limit, the photos stay and can be removed, but no more go in.
    await db('users').where({ id: bilbo.id }).update({ planId: 'free' });

    await http
      .delete(`/stories/${storyId}/slides/${slideId}/photos/${photo.id}`)
      .set('Cookie', bilbo.cookie)
      .expect(200)
      .expect(({ body }) => expect(body.slides[0].photos).toHaveLength(2));
    expect(existsSync(join(uploads, key))).toBe(false);
    await upload(bilbo.cookie).expect(402);

    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', bilbo.cookie)
      .expect(201);
    const slug = (await db('stories').where({ id: storyId }).first('slug'))
      .slug as string;
    const published = await http.get(`/public/stories/${slug}`).expect(200);
    expect(published.body.slides[0].photos).toHaveLength(2);
    expect(published.body.slides[0].id).toBeUndefined();

    // The story's cards carry its first photos.
    const mine = await http
      .get('/stories')
      .set('Cookie', bilbo.cookie)
      .expect(200);
    expect(
      mine.body.find((item: { id: string }) => item.id === storyId).coverPhotos,
    ).toHaveLength(2);
    const community = await http
      .get('/community')
      .set('Cookie', gollum.cookie)
      .expect(200);
    expect(
      community.body.find((item: { slug: string }) => item.slug === slug)
        .coverPhotos,
    ).toHaveLength(2);

    // Deleting the story removes its files too.
    const left = (
      published.body.slides[0].photos as Array<{ url: string }>
    ).map((item) => item.url.replace('http://media.test/', ''));
    await http
      .delete(`/stories/${storyId}`)
      .set('Cookie', bilbo.cookie)
      .expect(204);
    for (const file of left)
      expect(existsSync(join(uploads, file))).toBe(false);
    // Nor are the story's folders left behind.
    expect(existsSync(join(uploads, 'stories', storyId))).toBe(false);
  });
});
