import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { readAgentFolder } from './assistant.config.js';
import { AssistantService, splitNotes } from './assistant.service.js';
import { type AssistantStore, redact } from './assistant.store.js';

const AGENT_DIR = resolve(
  import.meta.dirname,
  '../../../agents/story-assistant',
);

/** The service on the repository's folder, with calls recorded nowhere. */
function serviceWith(config: ConfigService, record = vi.fn()) {
  const store = {
    active: async () => ({
      version: 0,
      files: await readAgentFolder(AGENT_DIR),
    }),
    record,
  } as unknown as AssistantStore;
  return new AssistantService(config, store);
}

describe('AssistantService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns a malformed provider text into a controlled service error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"text":123}' } }],
        }),
      }),
    );
    const service = serviceWith(
      new ConfigService({
        LLM_URL: 'http://model.test',
        ASSISTANT_DIR: AGENT_DIR,
      }),
    );

    await expect(
      service.draftSlide({
        title: 'Chegada',
        answers: { experience: 'feliz', special: '' },
      }),
    ).rejects.toMatchObject({
      constructor: ServiceUnavailableException,
      message:
        'O assistente respondeu de forma inválida. Tente de novo em instantes.',
    });
  });

  it('suggests a title without the quotes and final period models add', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: { content: '{"title":"“Ouro Preto em ouro e pedra.”"}' },
            },
          ],
        }),
      }),
    );
    const service = serviceWith(
      new ConfigService({
        LLM_URL: 'http://model.test',
        ASSISTANT_DIR: AGENT_DIR,
      }),
    );

    await expect(
      service.draftTitle({
        answers: { destination: 'Ouro Preto', highlight: '', special: '' },
      }),
    ).resolves.toEqual({ text: 'Ouro Preto em ouro e pedra' });
  });

  it('suggests a starting page without asking the model when there are no stories', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const service = serviceWith(
      new ConfigService({
        LLM_URL: 'http://model.test',
        ASSISTANT_DIR: AGENT_DIR,
      }),
    );
    await expect(
      service.draftProfile({ name: 'Léo', stories: [] }),
    ).resolves.toMatchObject({
      title: 'Diário de bordo de Léo',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the reasoning and confidence for the record, never for the app', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          model: 'qwen',
          choices: [
            {
              message: {
                content:
                  '{"title":"Recife em frevo","reasoning":"o destaque fala de frevo","confidence":0.8}',
              },
              finish_reason: 'stop',
            },
          ],
        }),
      }),
    );
    const record = vi.fn();
    const service = serviceWith(
      new ConfigService({
        LLM_URL: 'http://model.test',
        ASSISTANT_DIR: AGENT_DIR,
      }),
      record,
    );
    const input = {
      answers: { destination: 'Recife', highlight: 'frevo', special: '' },
    };

    await expect(service.draftTitle(input, { jobId: '42' })).resolves.toEqual({
      text: 'Recife em frevo',
    });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        step: 'title',
        status: 'ok',
        model: 'qwen',
        finishReason: 'stop',
        confidence: 0.8,
        jobId: '42',
        payload: expect.objectContaining({
          input,
          answer: { title: 'Recife em frevo' },
          reasoning: 'o destaque fala de frevo',
        }),
      }),
    );
  });
});

describe('splitNotes', () => {
  it('takes the notes out of the answer and ignores ones of the wrong type', () => {
    expect(
      splitNotes({ text: 'oi', reasoning: '  porque sim ', confidence: 0.5 }),
    ).toEqual({
      answer: { text: 'oi' },
      notes: { reasoning: 'porque sim', confidence: 0.5 },
    });
    expect(splitNotes({ text: 'oi', confidence: 'alta' })).toEqual({
      answer: { text: 'oi' },
      notes: {},
    });
    expect(splitNotes(undefined)).toEqual({ answer: undefined, notes: {} });
  });
});

describe('redact', () => {
  it('masks e-mails, CPFs and phones anywhere in the value', () => {
    expect(
      redact({
        answers: [
          'escreva para ana.souza+viagem@gmail.com',
          'CPF 123.456.789-09 ou 12345678909',
          'liga (11) 91234-5678 ou +55 21 3456-7890',
        ],
        days: 3,
      }),
    ).toEqual({
      answers: [
        'escreva para [email]',
        'CPF [cpf] ou [cpf]',
        'liga [telefone] ou [telefone]',
      ],
      days: 3,
    });
  });

  it('leaves years and short numbers alone', () => {
    expect(redact('Em 2024 subi 3 morros em 12 dias')).toBe(
      'Em 2024 subi 3 morros em 12 dias',
    );
  });
});
