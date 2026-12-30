import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { confirmSignup } from './confirm.js';

const ADVENTURER = {
  name: 'Bilbo',
  email: 'Bilbo@Shire.test',
  password: 'There-and-back1',
  acceptTerms: true,
  termsVersion: TERMS_VERSION,
};

/** The session cookie a response set, ready for a Cookie header. */
function sessionCookie(response: request.Response): string {
  const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? []);
  const session = cookies.find((cookie) =>
    cookie.startsWith('bagtale_session='),
  );
  if (!session) throw new Error('No session cookie was set');
  return session.split(';')[0];
}

describe('Auth (e2e)', () => {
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

  afterAll(async () => {
    await app.close();
  });

  it('keeps /health public and everything else behind a session', async () => {
    await http.get('/health').expect(200);
    await http.get('/auth/me').expect(401);
  });

  it('signs up, reads the session and signs in again', async () => {
    const signup = await http.post('/auth/signup').send(ADVENTURER).expect(201);
    await confirmSignup(app, signup);
    expect(signup.body.user).toMatchObject({
      name: 'Bilbo',
      email: 'bilbo@shire.test',
    });
    expect(signup.body.user.passwordHash).toBeUndefined();

    const me = await http
      .get('/auth/me')
      .set('Cookie', sessionCookie(signup))
      .expect(200);
    expect(me.body.user.email).toBe('bilbo@shire.test');

    await http
      .post('/auth/login')
      .send({ email: ADVENTURER.email, password: ADVENTURER.password })
      .expect(200);
    await http.post('/auth/signup').send(ADVENTURER).expect(409);
  });

  it('refuses a wrong password and a weak one', async () => {
    await http
      .post('/auth/login')
      .send({ email: ADVENTURER.email, password: 'wrong' })
      .expect(401);
    await http
      .post('/auth/signup')
      .send({ ...ADVENTURER, email: 'frodo@shire.test', password: 'weak' })
      .expect(400);
  });

  it('refuses an account without accepting the current terms', async () => {
    const frodo = { ...ADVENTURER, email: 'frodo.terms@shire.test' };
    await http
      .post('/auth/signup')
      .send({ ...frodo, acceptTerms: false })
      .expect(400);
    await http
      .post('/auth/signup')
      .send({ ...frodo, termsVersion: '2000-01-01' })
      .expect(400);
    await http
      .post('/auth/login')
      .send({ email: frodo.email, password: frodo.password })
      .expect(401);
  });

  it('signs other devices out when the password changes', async () => {
    const first = await http
      .post('/auth/login')
      .send({ email: ADVENTURER.email, password: ADVENTURER.password })
      .expect(200);
    const second = await http
      .post('/auth/login')
      .send({ email: ADVENTURER.email, password: ADVENTURER.password })
      .expect(200);
    const changed = await http
      .put('/auth/password')
      .set('Cookie', sessionCookie(second))
      .send({ newPassword: 'Back-again2' })
      .expect(204);
    await http.get('/auth/me').set('Cookie', sessionCookie(first)).expect(401);
    await http
      .get('/auth/me')
      .set('Cookie', sessionCookie(changed))
      .expect(200);
  });
});
