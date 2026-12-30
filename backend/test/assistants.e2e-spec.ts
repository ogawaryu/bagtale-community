import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Knex } from 'knex';
import { AppModule } from '../src/app.module.js';
import { AssistantStore } from '../src/assistant/assistant.store.js';
import { TERMS_VERSION } from '../src/auth/terms.js';
import { readAgentFolder } from '../src/assistant/assistant.config.js';
import { KNEX } from '../src/database/knex.js';
import { confirmSignup } from './confirm.js';

const TOKEN = 'assistants-service-token';
const AGENT = 'story-assistant';

describe('Internal assistants API (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let db: Knex;

  const auth = { Authorization: `Bearer ${TOKEN}` };
  const latest = () =>
    db('assistant_versions')
      .where({ agent: AGENT })
      .orderBy('version', 'desc')
      .first();

  beforeAll(async () => {
    // Nothing listens there: a call fails fast, no model needed.
    process.env.LLM_URL = 'http://127.0.0.1:9';
    process.env.ADMIN_API_TOKEN = TOKEN;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    http = request(app.getHttpServer());
    db = app.get<Knex>(KNEX);
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses without the service token', async () => {
    await http.get('/internal/assistants').expect(401);
    await http
      .get('/internal/assistants')
      .set('Authorization', 'Bearer wrong')
      .expect(401);
  });

  it('seeds every agent from its folder and lists them with their steps', async () => {
    const seeded = await latest();
    expect(seeded.createdBy).toBe('repositório');
    expect(seeded.files).toEqual(
      await readAgentFolder('../agents/story-assistant'),
    );

    const { body } = await http
      .get('/internal/assistants')
      .set(auth)
      .expect(200);
    expect(body.project).toBe('bagtale');
    const agent = body.agents.find((item: { id: string }) => item.id === AGENT);
    expect(agent.version).toBeGreaterThanOrEqual(1);
    expect(agent.steps.map((step: { id: string }) => step.id)).toEqual([
      'slide',
      'title',
      'profile',
    ]);
    expect(agent.steps[1].sample).toEqual({
      answers: expect.objectContaining({ destination: expect.any(String) }),
    });
    expect(agent.evalCases).toBeGreaterThan(0);
  });

  it('saves a valid version, which the assistant uses from then on', async () => {
    const { body: defaults } = await http
      .get(`/internal/assistants/${AGENT}/default`)
      .set(auth)
      .expect(200);
    const files = {
      ...defaults.files,
      'slide/system.md': 'Escreva um slide curto.',
    };
    const before = (await latest()).version;
    const { body } = await http
      .post(`/internal/assistants/${AGENT}/versions`)
      .set(auth)
      .send({ files, note: 'Prompt mais curto', admin: 'Ana' })
      .expect(201);
    expect(body.version).toBe(before + 1);
    const saved = await latest();
    expect(saved).toMatchObject({
      createdBy: 'Ana',
      note: 'Prompt mais curto',
    });
    expect(saved.files['slide/system.md']).toBe('Escreva um slide curto.');
  });

  it('refuses a broken version, naming the file', async () => {
    const { body: defaults } = await http
      .get(`/internal/assistants/${AGENT}/default`)
      .set(auth);
    const before = (await latest()).version;
    const { body } = await http
      .post(`/internal/assistants/${AGENT}/versions`)
      .set(auth)
      .send({
        files: { ...defaults.files, 'title/schema.json': '{"type":"object"}' },
        admin: 'Ana',
      })
      .expect(400);
    expect(body.message).toContain('title/schema.json');
    await http
      .post(`/internal/assistants/${AGENT}/versions`)
      .set(auth)
      .send({ files: { '../x.md': 'nope' }, admin: 'Ana' })
      .expect(400);
    expect((await latest()).version).toBe(before);
  });

  it('tries a step and writes the call down, what was typed apart and masked', async () => {
    await http
      .post(`/internal/assistants/${AGENT}/try`)
      .set(auth)
      .send({ step: 'title', input: {} })
      .expect(400);
    await http
      .post('/internal/assistants/nobody/try')
      .set(auth)
      .send({
        step: 'title',
        input: { answers: { destination: 'x', highlight: '', special: '' } },
      })
      .expect(404);

    const { body } = await http
      .post(`/internal/assistants/${AGENT}/try`)
      .set(auth)
      .send({
        step: 'title',
        input: {
          answers: {
            destination: 'praia secreta',
            highlight: 'falar com joao@praia.test',
            special: '',
          },
        },
      })
      .expect(201);
    // The model isn't there: the result says so, with the prompt that would have gone.
    expect(body.error).toBeTruthy();
    expect(body.trace[0].messages.at(-1).content).toContain('praia secreta');
    await new Promise((resolve) => setTimeout(resolve, 100));
    const call = await db('assistant_calls')
      .where({ agent: AGENT, source: 'backoffice' })
      .orderBy('id', 'desc')
      .first();
    expect(call).toMatchObject({ step: 'title', status: 'error' });
    expect(JSON.stringify(call)).not.toContain('secreta');
    const payload = await db('assistant_call_payloads')
      .where({ callId: call.id })
      .first();
    expect(payload.input.answers.destination).toBe('praia secreta');
    expect(JSON.stringify(payload)).not.toContain('joao@praia.test');
    expect(JSON.stringify(payload)).toContain('[email]');
  });

  it('purges old payloads but keeps the ones promoted to the dataset', async () => {
    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    const rows = await db('assistant_calls')
      .insert(
        [1, 2].map(() => ({
          agent: AGENT,
          step: 'title',
          version: 0,
          source: 'app',
          status: 'ok',
          durationMs: 1,
          createdAt: old,
        })),
      )
      .returning('id');
    const [gone, kept] = rows.map((row: { id: string }) => row.id);
    await db('assistant_call_payloads').insert([
      { callId: gone, messages: '[]' },
      { callId: kept, messages: '[]', keep: true },
    ]);

    await app.get(AssistantStore).purge();

    const left = await db('assistant_call_payloads')
      .whereIn('callId', [gone, kept])
      .pluck('callId');
    expect(left).toEqual([kept]);
  });

  it('takes feedback only on the user’s own job', async () => {
    const signup = async (name: string) => {
      const response = await http
        .post('/auth/signup')
        .send({
          name,
          email: `${name.toLowerCase()}.${Date.now()}.assistants@shire.test`,
          password: 'Adventure1!',
          acceptTerms: true,
          termsVersion: TERMS_VERSION,
        })
        .expect(201);
      await confirmSignup(app, response);
      return ([] as string[])
        .concat(response.headers['set-cookie'] ?? [])
        .map((value) => value.split(';')[0])
        .join('; ');
    };
    const frodo = await signup('Frodo');
    const sam = await signup('Sam');
    const { body } = await http
      .post('/assistant/title')
      .set('Cookie', frodo)
      .send({
        answers: { destination: 'Valfenda', highlight: '', special: '' },
      })
      .expect(202);
    // The model isn't there: wait for the job to fail and its call to be written down.
    for (let i = 0; i < 50; i++) {
      const call = await db('assistant_calls')
        .where({ jobId: body.jobId })
        .first();
      if (call) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    await http
      .post(`/assistant/jobs/${body.jobId}/feedback`)
      .set('Cookie', frodo)
      .send({ outcome: 'maybe' })
      .expect(400);
    await http
      .post(`/assistant/jobs/${body.jobId}/feedback`)
      .set('Cookie', sam)
      .send({ outcome: 'accepted' })
      .expect(404);
    await http
      .post(`/assistant/jobs/${body.jobId}/feedback`)
      .set('Cookie', frodo)
      .send({ outcome: 'discarded' })
      .expect(204);
    expect(
      await db('assistant_calls').where({ jobId: body.jobId }).first(),
    ).toMatchObject({ outcome: 'discarded' });
  });

  it('refuses a draft that does not load', async () => {
    const { body } = await http
      .post(`/internal/assistants/${AGENT}/try`)
      .set(auth)
      .send({
        files: { 'config.json': '{' },
        step: 'title',
        input: { answers: { destination: 'x', highlight: '', special: '' } },
      })
      .expect(400);
    expect(body.message).toContain('config.json');
  });
});
