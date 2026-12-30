import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { confirmSignup } from './confirm.js';

describe('Usernames (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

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
  });

  afterAll(() => app.close());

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
    return { cookie, username: response.body.user.profileSlug as string };
  }

  it('gives a username from the name, checks and changes it, and opens the page by it', async () => {
    const word = `sam${randomUUID().slice(0, 6)}`;
    const first = await signup(`Sam ${word}`);
    expect(first.username).toBe(`sam.${word}`);
    // The same name again: five digits after it.
    const second = await signup(`Sam ${word}`);
    expect(second.username).toMatch(new RegExp(`^sam\\.${word}\\d{5}$`));

    const check = (cookie: string, u: string) =>
      http
        .get('/profile/username')
        .query({ u })
        .set('Cookie', cookie)
        .expect(200);
    await check(second.cookie, first.username).expect(({ body }) =>
      expect(body).toMatchObject({
        available: false,
        message: 'Esse nome já está em uso.',
      }),
    );
    await check(second.cookie, 'Ryu..x').expect(({ body }) =>
      expect(body.available).toBe(false),
    );
    const wanted = `gamgi.${word}`;
    await check(second.cookie, wanted.toUpperCase()).expect(({ body }) =>
      expect(body).toMatchObject({ username: wanted, available: true }),
    );

    await http
      .put('/profile/username')
      .set('Cookie', second.cookie)
      .send({ username: first.username })
      .expect(409);
    await http
      .put('/profile/username')
      .set('Cookie', second.cookie)
      .send({ username: 'no' })
      .expect(400);
    await http
      .put('/profile/username')
      .set('Cookie', second.cookie)
      .send({ username: wanted })
      .expect(200)
      .expect(({ body }) => expect(body.user.profileSlug).toBe(wanted));

    await http.get(`/public/profiles/${wanted}`).expect(200);
    await http.get(`/public/profiles/${wanted.toUpperCase()}`).expect(200);
    await http.get(`/public/profiles/${second.username}`).expect(404);
  });
});
