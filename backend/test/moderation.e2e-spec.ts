import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { confirmSignup } from './confirm.js';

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

describe('Moderation (e2e)', () => {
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
    db = app.get(KNEX);
  });

  afterAll(async () => app.close());

  async function signup(name: string, email: string) {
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
    return cookie(response);
  }

  async function published(session: string, title: string) {
    const created = await http
      .post('/stories')
      .set('Cookie', session)
      .send({ trip: TRIP, title })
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

  it('never shows the author moderation, and an edit sends the story back to the queue', async () => {
    const frodo = await signup('Frodo', 'frodo.moderation@shire.test');
    const { id } = await published(frodo, 'Moderada');
    await db('stories')
      .where({ id })
      .update({
        moderatedAt: new Date(Date.now() + 1000),
        moderatedBy: 'admin@alto.test',
      });

    const list = await http.get('/stories').set('Cookie', frodo).expect(200);
    const detail = await http
      .get(`/stories/${id}`)
      .set('Cookie', frodo)
      .expect(200);
    for (const story of [list.body[0], detail.body])
      for (const field of [
        'moderatedAt',
        'moderatedBy',
        'hiddenAt',
        'hiddenReason',
        'contentUpdatedAt',
      ])
        expect(story).not.toHaveProperty(field);

    const before = await db('stories')
      .where({ id })
      .first('contentUpdatedAt', 'moderatedAt');
    expect(before.contentUpdatedAt < before.moderatedAt).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await http
      .patch(`/stories/${id}`)
      .set('Cookie', frodo)
      .send({ title: 'Moderada, editada' })
      .expect(200);
    const after = await db('stories')
      .where({ id })
      .first('contentUpdatedAt', 'moderatedAt');
    expect(after.contentUpdatedAt > after.moderatedAt).toBe(true);
  });

  it('hides a rejected story from everyone but its author, who is not told', async () => {
    const sam = await signup('Sam', 'sam.moderation@shire.test');
    const merry = await signup('Merry', 'merry.moderation@shire.test');
    const { id, slug } = await published(sam, 'Reprovada');
    await db('stories')
      .where({ id })
      .update({ hiddenAt: new Date(), hiddenReason: 'spam' });

    await http.get(`/public/stories/${slug}`).expect(404);
    await http.get(`/public/stories/${slug}`).set('Cookie', merry).expect(404);
    const own = await http
      .get(`/public/stories/${slug}`)
      .set('Cookie', sam)
      .expect(200);
    expect(own.body).not.toHaveProperty('hiddenAt');
    const community = await http.get('/public/community?limit=24').expect(200);
    expect(
      community.body.map((story: { slug: string }) => story.slug),
    ).not.toContain(slug);
    const share = await http.get(`/public/share/h/${slug}`).expect(200);
    expect(share.text).not.toContain('Reprovada');
  });

  it('takes one open report per person, ignores the author and validates the reason', async () => {
    const pippin = await signup('Pippin', 'pippin.moderation@shire.test');
    const merry = await signup('Merry', 'merry2.moderation@shire.test');
    const { id, slug } = await published(pippin, 'Denunciada');

    await http
      .post(`/public/stories/${slug}/report`)
      .send({ reason: 'nope' })
      .expect(400);
    await http
      .post(`/public/stories/${slug}/report`)
      .set('Cookie', merry)
      .send({ reason: 'spam', message: '  propaganda  ' })
      .expect(204);
    await http
      .post(`/public/stories/${slug}/report`)
      .set('Cookie', merry)
      .send({ reason: 'offensive' })
      .expect(204);
    await http
      .post(`/public/stories/${slug}/report`)
      .set('Cookie', pippin)
      .send({ reason: 'other' })
      .expect(204);
    await http
      .post(`/public/stories/${slug}/report`)
      .send({ reason: 'privacy' })
      .expect(204);
    await http
      .post('/public/stories/nao-existe-123456/report')
      .send({ reason: 'spam' })
      .expect(404);

    const reports = await db('story_reports')
      .where({ storyId: id })
      .orderBy('createdAt')
      .select('reporter', 'reason', 'message', 'resolvedAt');
    expect(reports).toHaveLength(2);
    expect(reports[0]).toMatchObject({
      reason: 'spam',
      message: 'propaganda',
      resolvedAt: null,
    });
    expect(reports[1].reporter).toMatch(/^anon:/);

    // A review resolves it; the same person can report again after that.
    await db('story_reports')
      .where({ storyId: id })
      .update({ resolvedAt: new Date() });
    await http
      .post(`/public/stories/${slug}/report`)
      .set('Cookie', merry)
      .send({ reason: 'violence' })
      .expect(204);
    const reopened = await db('story_reports')
      .where({ storyId: id })
      .whereNull('resolvedAt')
      .select('reason');
    expect(reopened).toEqual([{ reason: 'violence' }]);
  });
});
