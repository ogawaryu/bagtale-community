import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { confirmSignup } from './confirm.js';

process.env.ADMIN_API_TOKEN ??= 'test-service-token';
const TOKEN = process.env.ADMIN_API_TOKEN;

describe('Deleting an account (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;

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
    db = moduleRef.get(KNEX);
  });

  afterAll(async () => {
    await app.close();
  });

  async function signup(name: string) {
    const email = `${randomUUID()}@shire.test`;
    const response = await http
      .post('/auth/signup')
      .send({
        name,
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
    return { cookie, email, id: response.body.user.id as string };
  }

  it('lets the adventurer delete their own account, with their password', async () => {
    const frodo = await signup('Frodo');
    await http
      .post('/stories')
      .set('Cookie', frodo.cookie)
      .send({
        title: 'Rumo a Mordor',
        trip: {
          destination: 'Mordor',
          highlight: 'A montanha',
          special: 'Sam',
        },
      })
      .expect(201);

    await http
      .delete('/account')
      .set('Cookie', frodo.cookie)
      .send({ password: 'wrong' })
      .expect(401);
    await http
      .delete('/account')
      .set('Cookie', frodo.cookie)
      .send({ password: 'Adventure1!' })
      .expect(204);

    // The account and its stories are gone.
    expect(await db('users').where({ id: frodo.id }).first()).toBeUndefined();
    expect(await db('stories').where({ userId: frodo.id })).toHaveLength(0);
    await http
      .post('/auth/login')
      .send({ email: frodo.email, password: 'Adventure1!' })
      .expect(401);
  });

  it('deletes an account through the admin API, only with its token', async () => {
    const sam = await signup('Sam');
    await http.delete(`/internal/accounts/${sam.id}`).expect(401);
    await http
      .delete(`/internal/accounts/${sam.id}`)
      .set('Authorization', 'Bearer wrong')
      .expect(401);

    await http
      .delete(`/internal/accounts/${sam.id}`)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(204);
    expect(await db('users').where({ id: sam.id }).first()).toBeUndefined();
    await http
      .delete(`/internal/accounts/${sam.id}`)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });
});
