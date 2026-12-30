import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { confirmSignup } from './confirm.js';

// Photos go to a temporary folder (the local driver), removed at the end.
const uploads = mkdtempSync(join(tmpdir(), 'adventure-uploads-'));
process.env.STORAGE_DRIVER = 'local';
process.env.UPLOADS_DIR = uploads;
process.env.MEDIA_PUBLIC_URL = 'http://media.test';
process.env.ADMIN_API_TOKEN ??= 'test-service-token';
const TOKEN = process.env.ADMIN_API_TOKEN;

describe('Admin API story edits (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let picture: Buffer;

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
    picture = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#f2c14e' },
    })
      .jpeg()
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
    rmSync(uploads, { recursive: true, force: true });
  });

  it("edits any story's title, slide text and pictures with the service token, files included", async () => {
    const signup = await http
      .post('/auth/signup')
      .send({
        name: 'Frodo',
        email: `${randomUUID()}@shire.test`,
        password: 'Adventure1!',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      })
      .expect(201);
    await confirmSignup(app, signup);
    const cookie = ([] as string[])
      .concat(signup.headers['set-cookie'] ?? [])[0]
      .split(';')[0];
    const story = await http
      .post('/stories')
      .set('Cookie', cookie)
      .send({
        title: 'O Condado',
        trip: {
          destination: 'Condado',
          highlight: 'a festa',
          special: 'a comida',
        },
      })
      .expect(201);
    const id = story.body.id as string;
    const withSlide = await http
      .post(`/stories/${id}/slides`)
      .set('Cookie', cookie)
      .send({
        title: 'Bolsão',
        lng: -46.6,
        lat: -23.5,
        text: 'Saí de casa.',
        answers: { experience: 'a porta verde', special: '' },
      })
      .expect(201);
    const slideId = withSlide.body.slides[0].id as string;
    const auth = { Authorization: `Bearer ${TOKEN}` };

    // Without the token, nothing changes.
    await http
      .patch(`/internal/stories/${id}`)
      .send({ title: 'X' })
      .expect(401);
    await http
      .patch(`/internal/stories/${id}`)
      .set('Authorization', 'Bearer wrong')
      .send({ title: 'X' })
      .expect(401);

    await http
      .patch(`/internal/stories/${id}`)
      .set(auth)
      .send({ title: 'Lá e de volta' })
      .expect(200)
      .expect(({ body }) => expect(body.title).toBe('Lá e de volta'));

    // The text changes; the pin and the "Gerar com IA" answers stay.
    const edited = await http
      .patch(`/internal/stories/${id}/slides/${slideId}`)
      .set(auth)
      .send({ title: 'A Toca', place: 'Bolsão', text: 'Uma festa inesperada.' })
      .expect(200);
    expect(edited.body.slides[0]).toMatchObject({
      title: 'A Toca',
      place: 'Bolsão',
      text: 'Uma festa inesperada.',
      lng: -46.6,
      lat: -23.5,
      answers: { experience: 'a porta verde', special: '' },
    });
    await http
      .patch(`/internal/stories/${id}/slides/${slideId}`)
      .set(auth)
      .send({ title: '', text: 'x' })
      .expect(400);

    // Add, replace (the old file goes), then remove (its file goes too).
    const added = await http
      .post(`/internal/stories/${id}/slides/${slideId}/photos`)
      .set(auth)
      .attach('photo', picture, 'foto.jpg')
      .expect(201);
    const first = added.body.slides[0].photos[0] as { id: string; url: string };
    const firstFile = join(
      uploads,
      first.url.replace('http://media.test/', ''),
    );
    expect(existsSync(firstFile)).toBe(true);

    await http
      .put(`/internal/stories/${id}/slides/${slideId}/photo`)
      .set(auth)
      .attach('photo', Buffer.from('not a picture'), 'foto.jpg')
      .expect(400);
    expect(existsSync(firstFile)).toBe(true);

    const replaced = await http
      .put(`/internal/stories/${id}/slides/${slideId}/photo`)
      .set(auth)
      .attach('photo', picture, 'foto.jpg')
      .expect(200);
    const photos = replaced.body.slides[0].photos as Array<{
      id: string;
      url: string;
    }>;
    expect(photos).toHaveLength(1);
    expect(photos[0].id).not.toBe(first.id);
    expect(existsSync(firstFile)).toBe(false);
    const secondFile = join(
      uploads,
      photos[0].url.replace('http://media.test/', ''),
    );

    await http
      .delete(
        `/internal/stories/${id}/slides/${slideId}/photos/${photos[0].id}`,
      )
      .set(auth)
      .expect(200)
      .expect(({ body }) => expect(body.slides[0].photos).toHaveLength(0));
    expect(existsSync(secondFile)).toBe(false);

    // Deleting the story removes its rows and its photos' files.
    await http
      .post(`/internal/stories/${id}/slides/${slideId}/photos`)
      .set(auth)
      .attach('photo', picture, 'last.jpg')
      .expect(201);
    const lastFile = join(
      uploads,
      (
        (await http.get(`/stories/${id}`).set('Cookie', cookie).expect(200))
          .body.slides[0].photos[0].url as string
      ).replace('http://media.test/', ''),
    );
    expect(existsSync(lastFile)).toBe(true);
    await http.delete(`/internal/stories/${id}`).expect(401);
    await http.delete(`/internal/stories/${id}`).set(auth).expect(204);
    expect(existsSync(lastFile)).toBe(false);
    await http.get(`/stories/${id}`).set('Cookie', cookie).expect(404);
    await http.delete(`/internal/stories/${id}`).set(auth).expect(404);

    await http
      .patch(`/internal/stories/${randomUUID()}`)
      .set(auth)
      .send({ title: 'Nada' })
      .expect(404);
  });
});
