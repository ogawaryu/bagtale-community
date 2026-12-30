import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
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

describe('Share previews (e2e)', () => {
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

  afterAll(async () => app.close());

  async function publishedStory(visibility: 'public' | 'friends') {
    const signup = await http
      .post('/auth/signup')
      .send({
        name: 'Bilbo <Bolseiro>',
        email: `bilbo.share.${visibility}@shire.test`,
        password: 'Adventure1!',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      })
      .expect(201);
    await confirmSignup(app, signup);
    const session = cookie(signup);
    const created = await http
      .post('/stories')
      .set('Cookie', session)
      .send({ trip: TRIP, title: 'Lá & de volta' })
      .expect(201);
    await http
      .post(`/stories/${created.body.id}/slides`)
      .set('Cookie', session)
      .send(slide('A partida'))
      .expect(201);
    const published = await http
      .post(`/stories/${created.body.id}/publish`)
      .set('Cookie', session)
      .send({ visibility })
      .expect(201);
    return {
      id: created.body.id as string,
      slug: published.body.slug as string,
      session,
    };
  }

  it("gives robots a public story's title, text and link, escaped, without counting a view", async () => {
    const { id, slug, session } = await publishedStory('public');
    const page = await http
      .get(`/public/share/h/${slug}`)
      .expect(200)
      .expect('Content-Type', /text\/html/);
    expect(page.text).toContain(
      '<meta property="og:title" content="Lá &amp; de volta — Bilbo &lt;Bolseiro&gt;" />',
    );
    expect(page.text).toContain('content="Texto de A partida"');
    expect(page.text).toMatch(/og:url" content="[^"]*\/h\/[^"]+"/);
    expect(page.text).toContain(
      '<meta property="article:author" content="Bilbo &lt;Bolseiro&gt;" />',
    );
    expect(page.text).toMatch(
      /article:published_time" content="\d{4}-\d{2}-\d{2}T/,
    );

    const story = await http
      .get(`/stories/${id}`)
      .set('Cookie', session)
      .expect(200);
    expect(story.body.views).toBe(0);
  });

  it('shows only that a friends-only story exists, and nothing for unknown ones', async () => {
    const { slug } = await publishedStory('friends');
    const page = await http.get(`/public/share/h/${slug}`).expect(200);
    expect(page.text).not.toContain('Lá &amp; de volta');
    expect(page.text).not.toContain('Texto de A partida');
    expect(page.text).not.toContain('og:image');
    expect(page.text).not.toContain('article:author');
    await http.get(`/public/share/h/${slug}/image.jpg`).expect(404);

    const unknown = await http
      .get('/public/share/h/nao-existe-123456')
      .expect(200);
    expect(unknown.text).toContain('<title>Bagtale</title>');
    await http.get('/public/share/h/nao-existe-123456/image.jpg').expect(404);
  });
});
