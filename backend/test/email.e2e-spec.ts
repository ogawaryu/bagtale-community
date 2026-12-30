import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { KNEX } from '../src/database/knex.js';
import { MailService, type Mail } from '../src/mail/mail.service.js';

function cookie(response: request.Response): string {
  return ([] as string[])
    .concat(response.headers['set-cookie'] ?? [])[0]
    .split(';')[0];
}

/** The token in the last link e-mailed to `to`. */
function tokenFrom(sent: Mail[], to: string, path: string): string {
  const mail = sent.filter((m) => m.to === to).at(-1);
  const match = mail?.text.match(new RegExp(`${path}\\?token=([\\w-]+)`));
  if (!match) throw new Error(`No ${path} link was e-mailed to ${to}`);
  return match[1];
}

describe('E-mail confirmation and password reset (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;
  const sent: Mail[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ send: (mail: Mail) => (sent.push(mail), Promise.resolve()) })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    http = request(app.getHttpServer());
    db = app.get(KNEX);
  });

  afterAll(async () => app.close());

  async function signup() {
    const email = `${randomUUID()}@shire.test`;
    const response = await http
      .post('/auth/signup')
      .send({
        name: 'Frodo',
        email,
        password: 'Adventure1!',
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      })
      .expect(201);
    return { email, cookie: cookie(response), user: response.body.user };
  }

  it('locks the app until the e-mailed link is opened, once', async () => {
    const frodo = await signup();
    expect(frodo.user.emailConfirmed).toBe(false);

    const me = await http
      .get('/auth/me')
      .set('Cookie', frodo.cookie)
      .expect(200);
    expect(me.body.user.emailConfirmed).toBe(false);
    const locked = await http
      .get('/plan')
      .set('Cookie', frodo.cookie)
      .expect(403);
    expect(locked.body.code).toBe('email_unconfirmed');

    await http
      .post('/auth/resend-confirmation')
      .set('Cookie', frodo.cookie)
      .expect(204);
    const token = tokenFrom(sent, frodo.email, '/confirmar');
    await http.post('/auth/confirm-email').send({ token }).expect(204);
    await http.post('/auth/confirm-email').send({ token }).expect(400);

    await http.get('/plan').set('Cookie', frodo.cookie).expect(200);
    const confirmed = await http.get('/auth/me').set('Cookie', frodo.cookie);
    expect(confirmed.body.user.emailConfirmed).toBe(true);
  });

  it('refuses an expired link', async () => {
    const frodo = await signup();
    const token = tokenFrom(sent, frodo.email, '/confirmar');
    await db('email_tokens')
      .where({ userId: frodo.user.id })
      .update({ expiresAt: new Date(Date.now() - 1000) });
    await http.post('/auth/confirm-email').send({ token }).expect(400);
  });

  it('sends two reset links a day, and the new password signs every device out', async () => {
    const frodo = await signup();
    const before = sent.length;
    await http
      .post('/auth/forgot-password')
      .send({ email: 'nobody@shire.test' })
      .expect(204);
    expect(sent.length).toBe(before);

    await http
      .post('/auth/forgot-password')
      .send({ email: frodo.email })
      .expect(204);
    await http
      .post('/auth/forgot-password')
      .send({ email: frodo.email.toUpperCase() })
      .expect(204);
    const limited = await http
      .post('/auth/forgot-password')
      .send({ email: frodo.email })
      .expect(429);
    expect(limited.body.message).toContain('2 links');

    const token = tokenFrom(sent, frodo.email, '/nova-senha');
    await http
      .post('/auth/reset-password')
      .send({ token, newPassword: 'weak' })
      .expect(400);
    const reset = await http
      .post('/auth/reset-password')
      .send({ token, newPassword: 'Back-again2!' })
      .expect(200);
    // The link proved the e-mail is theirs.
    expect(reset.body.user.emailConfirmed).toBe(true);
    await http.get('/auth/me').set('Cookie', frodo.cookie).expect(401);
    await http.get('/plan').set('Cookie', cookie(reset)).expect(200);
    await http
      .post('/auth/login')
      .send({ email: frodo.email, password: 'Back-again2!' })
      .expect(200);
  });

  it('keeps a deactivated account out', async () => {
    const frodo = await signup();
    await db('users')
      .where({ id: frodo.user.id })
      .update({ disabledAt: new Date() });
    await http.get('/auth/me').set('Cookie', frodo.cookie).expect(401);
    const login = await http
      .post('/auth/login')
      .send({ email: frodo.email, password: 'Adventure1!' })
      .expect(403);
    expect(login.body.message).toContain('desativada');
    const before = sent.length;
    await http
      .post('/auth/forgot-password')
      .send({ email: frodo.email })
      .expect(204);
    expect(sent.length).toBe(before);
  });
});
