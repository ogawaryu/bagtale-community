import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { aiMonth } from '../src/plans/plan.js';
import { confirmSignup } from './confirm.js';
import { lowerLimits } from './limits.js';

function cookie(response: request.Response): string {
  return ([] as string[])
    .concat(response.headers['set-cookie'] ?? [])[0]
    .split(';')[0];
}

const slide = (title: string) => ({
  title,
  place: 'Condado',
  lng: -46.6333,
  lat: -23.5505,
  text: `Texto de ${title}`,
  answers: { experience: 'Foi inesquecível', special: 'Uma surpresa' },
});

const TRIP = {
  destination: 'Condado',
  highlight: 'a festa de aniversário',
  special: 'a comida farta',
};

describe('Limits (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;
  let restoreLimits: () => Promise<void>;

  beforeAll(async () => {
    // Nothing listens there: the queued "Gerar com IA" fails fast, no model needed.
    process.env.LLM_URL = 'http://127.0.0.1:9';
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
  });

  afterAll(async () => {
    await restoreLimits();
    await app.close();
  });

  async function signup(name: string) {
    const response = await http
      .post('/auth/signup')
      .send({
        name,
        email: `${name.toLowerCase()}.${Date.now()}.perks@shire.test`,
        password: 'Adventure1!',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      })
      .expect(201);
    await confirmSignup(app, response);
    return { cookie: cookie(response), id: response.body.user.id as string };
  }

  async function published(session: string) {
    const created = await http
      .post('/stories')
      .set('Cookie', session)
      .send({ trip: TRIP, title: 'Com trilha' })
      .expect(201);
    const id = created.body.id as string;
    await http
      .post(`/stories/${id}/slides`)
      .set('Cookie', session)
      .send(slide('A partida'))
      .expect(201);
    const { body } = await http
      .post(`/stories/${id}/publish`)
      .set('Cookie', session)
      .expect(201);
    return { id, slug: body.slug as string };
  }

  it('caps "Gerar com IA" a month when there is a limit', async () => {
    const frodo = await signup('Frodo');
    const draft = () =>
      http
        .post('/assistant/slide')
        .set('Cookie', frodo.cookie)
        .send({
          title: 'Bolsão',
          answers: { experience: 'Festa', special: '' },
        });
    await db('ai_usage').insert({
      userId: frodo.id,
      month: aiMonth(),
      count: 20,
    });
    await draft()
      .expect(402)
      .expect(({ body }) => expect(body.limit).toBe('ai'));
    const plan = await http
      .get('/plan')
      .set('Cookie', frodo.cookie)
      .expect(200);
    expect(plan.body.usage.aiThisMonth).toBe(20);

    await db('users').where({ id: frodo.id }).update({ planId: 'pro' });
    await draft().expect(202);
  });

  it('opens every theme and character item to everyone, and stamps stories only when asked', async () => {
    const sam = await signup('Sam');
    const { id, slug } = await published(sam.cookie);
    await http
      .put(`/stories/${id}/music`)
      .set('Cookie', sam.cookie)
      .send({ music: 'nope' })
      .expect(400);
    await http
      .put(`/stories/${id}/music`)
      .set('Cookie', sam.cookie)
      .send({ music: 'beach' })
      .expect(200);
    let story = await http.get(`/public/stories/${slug}`).expect(200);
    expect(story.body).toMatchObject({ music: 'beach', branding: true });
    await db('users').where({ id: sam.id }).update({ planId: 'pro' });
    story = await http.get(`/public/stories/${slug}`).expect(200);
    expect(story.body.branding).toBe(false);

    await http
      .put(`/stories/${id}/layout`)
      .set('Cookie', sam.cookie)
      .send({ layout: 'grid' })
      .expect(400);
    await http
      .put(`/stories/${id}/layout`)
      .set('Cookie', sam.cookie)
      .send({ layout: 'split' })
      .expect(200);

    const me = await http.get('/auth/me').set('Cookie', sam.cookie).expect(200);
    await http
      .put('/auth/look')
      .set('Cookie', sam.cookie)
      .send({
        look: { ...me.body.user.look, hat: 'crown', accessory: 'lantern' },
      })
      .expect(200);
  });
});
