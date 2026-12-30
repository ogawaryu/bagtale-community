import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module.js';

describe('API language (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers in Portuguese by default and to pt browsers', async () => {
    for (const language of [undefined, 'pt-BR,pt;q=0.9']) {
      const call = request(app.getHttpServer()).get('/auth/me');
      if (language) void call.set('Accept-Language', language);
      const response = await call.expect(401);
      expect(response.body.message).toBe('Faça login para continuar.');
    }
  });

  it('answers in English to other languages', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Accept-Language', 'en-US,en;q=0.9')
      .expect(401);
    expect(response.body).toMatchObject({
      statusCode: 401,
      message: 'Sign in to continue.',
    });
  });

  it('translates validation lists', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Accept-Language', 'de-DE')
      .send({ email: 'nope', password: '' })
      .expect(400);
    expect(response.body.message).toContain('Enter a valid e-mail.');
  });
});
