import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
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

describe('Stories (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;
  let restoreLimits: () => Promise<void>;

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
  });

  afterAll(async () => {
    await restoreLimits();
    await app.close();
  });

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
    return { cookie: cookie(response), user: response.body.user };
  }

  it('keeps CRUD private to the owner and publishes a safe stable link', async () => {
    const frodo = await signup('Frodo', 'frodo.stories@shire.test');
    const sam = await signup('Sam', 'sam.stories@shire.test');
    const created = await http
      .post('/stories')
      .set('Cookie', frodo.cookie)
      .send({ trip: TRIP, title: 'Lá e de volta outra vez' })
      .expect(201);
    const storyId = created.body.id as string;

    await http.get(`/stories/${storyId}`).set('Cookie', sam.cookie).expect(404);
    await http
      .patch(`/stories/${storyId}`)
      .set('Cookie', sam.cookie)
      .send({ title: 'Roubada' })
      .expect(404);
    await http
      .delete(`/stories/${storyId}`)
      .set('Cookie', sam.cookie)
      .expect(404);
    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .expect(400)
      .expect(({ body }) =>
        expect(body.message).toContain('pelo menos um slide'),
      );
    const withFirst = await http
      .post(`/stories/${storyId}/slides`)
      .set('Cookie', frodo.cookie)
      .send(slide('A partida'))
      .expect(201);
    const firstId = withFirst.body.slides[0].id as string;
    const withSecond = await http
      .post(`/stories/${storyId}/slides`)
      .set('Cookie', frodo.cookie)
      .send(slide('A chegada'))
      .expect(201);
    const secondId = withSecond.body.slides[1].id as string;
    await http
      .patch(`/stories/${storyId}/slides/${firstId}`)
      .set('Cookie', sam.cookie)
      .send(slide('Roubado'))
      .expect(404);
    await http
      .put(`/stories/${storyId}/slides/order`)
      .set('Cookie', frodo.cookie)
      .send({ ids: [firstId, firstId] })
      .expect(400);

    const ordered = await http
      .put(`/stories/${storyId}/slides/order`)
      .set('Cookie', frodo.cookie)
      .send({ ids: [secondId, firstId] })
      .expect(200);
    expect(ordered.body.slides.map((item: { id: string }) => item.id)).toEqual([
      secondId,
      firstId,
    ]);

    const published = await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .expect(201);
    const slug = published.body.slug as string;
    expect(slug).toMatch(/^la-e-de-volta-outra-vez-[a-f0-9]{6}$/);
    const publicStory = await http.get(`/public/stories/${slug}`).expect(200);
    expect(publicStory.body.author).toMatchObject({ name: 'Frodo' });
    expect(publicStory.body.author.email).toBeUndefined();
    expect(publicStory.body.id).toBeUndefined();
    expect(publicStory.body.slides[0].id).toBeUndefined();

    await http
      .post(`/stories/${storyId}/unpublish`)
      .set('Cookie', frodo.cookie)
      .expect(204);
    await http.get(`/public/stories/${slug}`).expect(404);
    const republished = await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .expect(201);
    expect(republished.body.slug).toBe(slug);

    // Friends only: the same link, open to anyone signed in, closed to anonymous visitors.
    const forFriends = await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .send({ visibility: 'friends' })
      .expect(201);
    expect(forFriends.body.slug).toBe(slug);
    await http.get(`/public/stories/${slug}`).expect(403);
    const asFriend = await http
      .get(`/public/stories/${slug}`)
      .set('Cookie', sam.cookie)
      .expect(200);
    expect(asFriend.body.visibility).toBe('friends');
    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .send({ visibility: 'everyone' })
      .expect(400);

    // Community: public stories only; views count each person once, never the author.
    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .send({ visibility: 'public' })
      .expect(201);
    await http.get(`/public/stories/${slug}`).expect(200);
    await http.get(`/public/stories/${slug}`).set('Cookie', sam.cookie);
    await http.get(`/public/stories/${slug}`).set('Cookie', frodo.cookie);
    const community = await http
      .get('/community')
      .set('Cookie', sam.cookie)
      .expect(200);
    const listed = (
      community.body as Array<{
        slug: string;
        views: number;
        slideCount: number;
      }>
    ).find((item) => item.slug === slug);
    // The anonymous visitor (counted before) and Sam: two people.
    expect(listed).toMatchObject({ views: 2, slideCount: 2 });
    // The landing page reads the same cards without a session, with the first slide's text.
    const landing = await http.get('/public/community?limit=50').expect(200);
    expect(landing.body.length).toBeLessThanOrEqual(24);
    const onLanding = (
      landing.body as Array<{ slug: string; excerpt: string | null }>
    ).find((item) => item.slug === slug);
    expect(onLanding?.excerpt).toMatch(/^Texto de /);
    expect(JSON.stringify(landing.body)).not.toMatch(/email|userId/);
    // Pages don't repeat stories.
    const [first, second] = await Promise.all([
      http.get('/public/community?limit=1&offset=0').expect(200),
      http.get('/public/community?limit=1&offset=1').expect(200),
    ]);
    if (second.body.length)
      expect(second.body[0].slug).not.toBe(first.body[0].slug);
    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .send({ visibility: 'friends' })
      .expect(201);
    const afterFriends = await http
      .get('/community')
      .set('Cookie', sam.cookie)
      .expect(200);
    expect(
      (afterFriends.body as Array<{ slug: string }>).some(
        (item) => item.slug === slug,
      ),
    ).toBe(false);
    await http.get('/community').expect(401);
    const landingAfterFriends = await http.get('/public/community').expect(200);
    expect(
      (landingAfterFriends.body as Array<{ slug: string }>).some(
        (item) => item.slug === slug,
      ),
    ).toBe(false);

    // Frodo's page: anyone sees his public stories (not friends-only), only he edits it.
    await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', frodo.cookie)
      .send({ visibility: 'public' })
      .expect(201);
    const frodoSlug = frodo.user.profileSlug as string;
    // The username: the name, five digits after it when another Frodo has it.
    expect(frodoSlug).toMatch(/^frodo(\d{5})?$/);
    const page = await http.get(`/public/profiles/${frodoSlug}`).expect(200);
    expect(page.body).toMatchObject({
      name: 'Frodo',
      isOwner: false,
      title: null,
    });
    expect(page.body.email).toBeUndefined();
    expect(
      page.body.stories.map((item: { slug: string }) => item.slug),
    ).toEqual([slug]);
    await http
      .put('/profile')
      .set('Cookie', frodo.cookie)
      .send({ title: '  Lá e de volta  ', bio: 'Um hobbit em viagem.' })
      .expect(200);
    const asOwner = await http
      .get(`/public/profiles/${frodoSlug}`)
      .set('Cookie', frodo.cookie)
      .expect(200);
    expect(asOwner.body).toMatchObject({
      isOwner: true,
      title: 'Lá e de volta',
      bio: 'Um hobbit em viagem.',
    });
    // Sam's edit changes only Sam's page.
    await http
      .put('/profile')
      .set('Cookie', sam.cookie)
      .send({ title: 'Jardineiro', bio: '' })
      .expect(200);
    const again = await http.get(`/public/profiles/${frodoSlug}`).expect(200);
    expect(again.body.title).toBe('Lá e de volta');
    await http.put('/profile').send({ title: 'x', bio: '' }).expect(401);
    await http
      .put('/profile')
      .set('Cookie', frodo.cookie)
      .send({ title: 'x'.repeat(61), bio: '' })
      .expect(400);
    await http.get('/public/profiles/ninguem-000000').expect(404);

    // A slide without its text keeps a story from being published.
    const draft = await http
      .post('/stories')
      .set('Cookie', frodo.cookie)
      .send({ trip: TRIP, title: 'Atalho para cogumelos' })
      .expect(201);
    await http
      .post(`/stories/${draft.body.id}/slides`)
      .set('Cookie', frodo.cookie)
      .send({ ...slide('Plantação'), text: '' })
      .expect(201);
    await http
      .post(`/stories/${draft.body.id}/publish`)
      .set('Cookie', frodo.cookie)
      .expect(400)
      .expect(({ body }) =>
        expect(body.message).toContain('texto de todos os slides'),
      );
  });

  it('serializes concurrent creates at the story limit', async () => {
    const pippin = await signup('Pippin', 'pippin.stories@shire.test');
    for (let index = 0; index < 9; index += 1)
      await http
        .post('/stories')
        .set('Cookie', pippin.cookie)
        .send({ trip: TRIP, title: `História ${index}` })
        .expect(201);
    const responses = await Promise.all([
      http
        .post('/stories')
        .set('Cookie', pippin.cookie)
        .send({ trip: TRIP, title: 'Dez' }),
      http
        .post('/stories')
        .set('Cookie', pippin.cookie)
        .send({ trip: TRIP, title: 'Onze' }),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 402]);
    expect(responses.find(({ status }) => status === 402)?.body).toMatchObject({
      limit: 'stories',
    });
    const list = await http
      .get('/stories')
      .set('Cookie', pippin.cookie)
      .expect(200);
    expect(list.body).toHaveLength(10);
  });

  it('serializes concurrent slide creates at the slide limit', async () => {
    const aragorn = await signup('Aragorn', 'aragorn.stories@gondor.test');
    const created = await http
      .post('/stories')
      .set('Cookie', aragorn.cookie)
      .send({ trip: TRIP, title: 'Caminhos do rei' })
      .expect(201);
    // The limit is 10 slides: two requests race for the tenth.
    for (let index = 0; index < 9; index += 1)
      await http
        .post(`/stories/${created.body.id}/slides`)
        .set('Cookie', aragorn.cookie)
        .send(slide(`Etapa ${index}`))
        .expect(201);
    const responses = await Promise.all([
      http
        .post(`/stories/${created.body.id}/slides`)
        .set('Cookie', aragorn.cookie)
        .send(slide('Décimo')),
      http
        .post(`/stories/${created.body.id}/slides`)
        .set('Cookie', aragorn.cookie)
        .send(slide('Décimo primeiro')),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 402]);
    expect(responses.find(({ status }) => status === 402)?.body).toMatchObject({
      limit: 'slides',
    });
  });

  it('after a downgrade, keeps a long story editable but locks every story past the story limit', async () => {
    const merry = await signup('Merry', 'merry.stories@shire.test');
    await db('users').where({ id: merry.user.id }).update({ planId: 'pro' });
    const created = await http
      .post('/stories')
      .set('Cookie', merry.cookie)
      .send({ trip: TRIP, title: 'A longa aventura' })
      .expect(201);
    const storyId = created.body.id as string;
    for (let index = 0; index < 12; index += 1)
      await http
        .post(`/stories/${storyId}/slides`)
        .set('Cookie', merry.cookie)
        .send(slide(`Parte ${index}`))
        .expect(201);
    const published = await http
      .post(`/stories/${storyId}/publish`)
      .set('Cookie', merry.cookie)
      .expect(201);
    await db('users').where({ id: merry.user.id }).update({ planId: 'free' });

    // More slides than the limit: still editable, but no new slide.
    await http
      .patch(`/stories/${storyId}`)
      .set('Cookie', merry.cookie)
      .send({ title: 'Ainda pode' })
      .expect(200);
    await http
      .post(`/stories/${storyId}/slides`)
      .set('Cookie', merry.cookie)
      .send(slide('Demais'))
      .expect(402)
      .expect(({ body }) => expect(body.limit).toBe('slides'));

    // More stories than the limit: every story is read-only until some are deleted.
    const extra = Array.from({ length: 10 }, (_, index) => ({
      id: `${storyId}-extra-${index}`,
      userId: merry.user.id,
      title: `Extra ${index}`,
    }));
    await db('stories').insert(extra);
    await http
      .patch(`/stories/${storyId}`)
      .set('Cookie', merry.cookie)
      .send({ title: 'Não pode' })
      .expect(402)
      .expect(({ body }) => expect(body.limit).toBe('locked'));
    await http
      .post(`/stories/${storyId}/unpublish`)
      .set('Cookie', merry.cookie)
      .expect(204);
    await http.get(`/public/stories/${published.body.slug}`).expect(404);
    await http
      .delete(`/stories/${extra[0].id}`)
      .set('Cookie', merry.cookie)
      .expect(204);
    await http
      .patch(`/stories/${storyId}`)
      .set('Cookie', merry.cookie)
      .send({ title: 'Pode novamente' })
      .expect(200);
  });
});
