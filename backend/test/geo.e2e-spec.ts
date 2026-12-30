import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { confirmSignup } from './confirm.js';

// Mapbox is replaced by a stub; supertest doesn't go through fetch.
process.env.MAPBOX_TOKEN = 'test-token';

describe('Geo search limits (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;
  let freeSearches: number;

  beforeAll(async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          features: [
            {
              geometry: { coordinates: [-38.5, -12.97] },
              properties: {
                name: 'Salvador',
                place_formatted: 'Bahia, Brasil',
              },
            },
          ],
        }),
      })),
    );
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
    freeSearches = (await db('plans').where({ id: 'free' }).first())
      .maxSearchesPerDay as number;
    // Small, so the test stays under the per-minute cap.
    await db('plans').where({ id: 'free' }).update({ maxSearchesPerDay: 3 });
  });

  afterAll(async () => {
    await db('plans')
      .where({ id: 'free' })
      .update({ maxSearchesPerDay: freeSearches });
    vi.unstubAllGlobals();
    await app.close();
  });

  async function signup(email: string) {
    const response = await http
      .post('/auth/signup')
      .send({
        name: 'Bilbo',
        email,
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

  const search = (cookie: string, session: string, q = 'Salvador') =>
    http.get('/geo/search').set('Cookie', cookie).query({ q, session });

  it('counts each search once a day, caps the day and lets a plan with room through', async () => {
    const bilbo = await signup(`bilbo.${randomUUID()}@shire.test`);
    await http
      .get('/geo/search')
      .query({ q: 'Salvador', session: randomUUID() })
      .expect(401);
    await search(bilbo.cookie, randomUUID(), 'Sa').expect(400);

    // Keystrokes of the same search count once.
    const first = randomUUID();
    const found = await search(bilbo.cookie, first).expect(200);
    expect(found.body[0]).toMatchObject({ name: 'Salvador' });
    await search(bilbo.cookie, first, 'Salvado').expect(200);
    await search(bilbo.cookie, randomUUID()).expect(200);
    // The reverse geocoding of a new slide is a search too: the third.
    await http
      .get('/geo/reverse')
      .set('Cookie', bilbo.cookie)
      .query({ lng: -38.5, lat: -12.97 })
      .expect(200)
      .expect(({ body }) => expect(body.name).toBe('Salvador'));

    await search(bilbo.cookie, randomUUID())
      .expect(429)
      .expect(({ body }) => {
        expect(body.limit).toBe('searches');
        expect(body.message).toContain('3 buscas de hoje');
      });
    // A search already counted goes on.
    await search(bilbo.cookie, first).expect(200);

    const plan = await http
      .get('/plan')
      .set('Cookie', bilbo.cookie)
      .expect(200);
    expect(plan.body.usage.searchesToday).toBe(3);

    await db('users').where({ id: bilbo.id }).update({ planId: 'pro' });
    await search(bilbo.cookie, randomUUID()).expect(200);
  });

  it('caps the calls one search makes', async () => {
    const frodo = await signup(`frodo.${randomUUID()}@shire.test`);
    const session = randomUUID();
    for (let call = 0; call < 10; call += 1)
      await search(frodo.cookie, session).expect(200);
    await search(frodo.cookie, session).expect(429);
  });
});
