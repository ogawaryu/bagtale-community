import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { t, type Locale } from '../i18n/locale.js';
import type { AgentId } from './assistant.agents.js';
import {
  MAX_PROFILE_BIO_CHARS,
  MAX_PROFILE_TITLE_CHARS,
  MAX_SLIDE_TEXT_CHARS,
  MAX_TITLE_CHARS,
} from './assistant.constants.js';
import {
  type AgentFiles,
  AssistantConfigError,
  type AssistantConfig,
  type ChatMessage,
  type SlideInput,
  type ProfileInput,
  type TitleInput,
  loadAssistant,
  profileMessages,
  slideMessages,
  titleMessages,
} from './assistant.config.js';
import { AssistantStore, type CallSource } from './assistant.store.js';

/** A slide's text written by the assistant, for the adventurer to review before saving. */
export interface SlideDraft {
  text: string;
}

/** An adventurer's page, suggested by the assistant. */
export interface ProfileDraft {
  title: string;
  bio: string;
}

/** How a call runs: the app's (the version in use) or the admin API's, maybe on a draft. */
export interface RunOptions {
  /** A draft's files instead of the version in use (a test or an eval from the admin API). */
  files?: AgentFiles;
  /** Those files' version, for the call's record (0, a draft, when absent). */
  version?: number;
  source?: CallSource;
  /** The app's queue job, so its feedback (accepted, edited, discarded) finds the call. */
  jobId?: string;
  /** Filled with each call to the model, for the admin API to show what went in and out. */
  trace?: CallTrace[];
  /** The adventurer's language: the prompts are Portuguese, so English is asked for on top. */
  locale?: Locale;
}

/** Added to the system prompt for English answers. */
const IN_ENGLISH =
  '\n\nWrite every text in the answer in English (the adventurer uses Bagtale in English), even though these instructions and the examples are in Portuguese. `reasoning` too.';

export interface CallTrace {
  step: string;
  messages: ChatMessage[];
  /** The model's answer as it came, before the backend tidies it. */
  answer?: unknown;
  durationMs: number;
  promptTokens?: number;
  completionTokens?: number;
  error?: string;
}

/** What a step's call needs besides the prompt: which agent and step, for the call's record. */
interface CallInfo {
  agent: AgentId;
  step: string;
  version: number;
  temperature: number;
  timeoutMs: number;
  maxTokens: number;
  /** The step's input, kept with the call to run it again or add it to the dataset. */
  input?: object;
}

/** What the model says about its answer besides it: in every step's schema, never for the app. */
interface AnswerNotes {
  reasoning?: string;
  confidence?: number;
}

/** The model's answer without its notes, and the notes. */
export function splitNotes(answer: unknown): {
  answer: unknown;
  notes: AnswerNotes;
} {
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer))
    return { answer, notes: {} };
  const { reasoning, confidence, ...rest } = answer as Record<string, unknown>;
  return {
    answer: rest,
    notes: {
      ...(typeof reasoning === 'string' && reasoning.trim()
        ? { reasoning: reasoning.trim() }
        : {}),
      ...(typeof confidence === 'number' ? { confidence } : {}),
    },
  };
}

/** What came back from the model: who answered, why it stopped, the tokens, and the answer. */
interface ModelReply {
  model?: string;
  finishReason?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  /** The answer as the model wrote it, notes included. */
  raw?: unknown;
}

const AGENT: AgentId = 'story-assistant';

/** Models like to wrap a title in quotes and end it with a period; titles shouldn't carry them. */
function cleanTitle(text: string): string {
  return text
    .trim()
    .replace(/^["'“”]+|["'“”.]+$/g, '')
    .trim();
}

/**
 * Talks to the local model through llama.cpp's OpenAI-compatible server (`LLM_URL`). The prompts, examples and answer format are the story assistant's
 * version in use (`AssistantStore`: edited through the admin API, seeded from agents/story-assistant),
 * read on every request so a new version applies at once. The JSON schema goes to the server, which
 * only lets the model write answers that fit it. Every call is written down in `assistant_calls`.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  private readonly url: string;

  constructor(
    config: ConfigService,
    private readonly store: AssistantStore,
  ) {
    this.url = config.get<string>('LLM_URL') ?? 'http://localhost:8081';
  }

  async draftSlide(
    input: SlideInput,
    run: RunOptions = {},
  ): Promise<SlideDraft> {
    const { version, assistant } = await this.load(run);
    const answer = await this.complete<SlideDraft>(
      run,
      slideMessages(assistant.slide, input),
      assistant.slide.schema,
      {
        ...assistant,
        ...assistant.slide,
        version,
        agent: AGENT,
        step: 'slide',
        input,
      },
    );
    if (
      !answer ||
      typeof answer.text !== 'string' ||
      answer.text.trim() === '' ||
      answer.text.length > MAX_SLIDE_TEXT_CHARS
    ) {
      throw new ServiceUnavailableException(
        'O assistente respondeu de forma inválida. Tente de novo em instantes.',
      );
    }
    return { text: answer.text.trim() };
  }

  /** A story title suggested from the trip; it comes back as `text`, like a slide's draft. */
  async draftTitle(
    input: TitleInput,
    run: RunOptions = {},
  ): Promise<SlideDraft> {
    const { version, assistant } = await this.load(run);
    const answer = await this.complete<{ title?: unknown }>(
      run,
      titleMessages(assistant.title, input),
      assistant.title.schema,
      {
        ...assistant,
        ...assistant.title,
        version,
        agent: AGENT,
        step: 'title',
        input,
      },
    );
    // Models like to wrap a title in quotes; the story title shouldn't carry them.
    const title =
      typeof answer?.title === 'string' ? cleanTitle(answer.title) : '';
    if (!title || title.length > MAX_TITLE_CHARS) {
      throw new ServiceUnavailableException(
        'O assistente respondeu de forma inválida. Tente de novo em instantes.',
      );
    }
    return { text: title };
  }

  /** A title and description for the adventurer's page, from their stories. */
  async draftProfile(
    input: ProfileInput,
    run: RunOptions = {},
  ): Promise<ProfileDraft> {
    // Nothing to tell yet: the model only invents places, so it isn't asked.
    if (input.stories.length === 0)
      return {
        title: t(
          `Diário de bordo de ${input.name}`,
          `${input.name}'s travel log`,
          run.locale,
        ).slice(0, MAX_PROFILE_TITLE_CHARS),
        bio: t(
          'Estou começando a minha jornada: cada viagem vai virar uma aventura contada parada por parada.',
          "I'm just starting my journey: every trip will become an adventure told stop by stop.",
          run.locale,
        ),
      };
    const { version, assistant } = await this.load(run);
    const answer = await this.complete<{ title?: unknown; bio?: unknown }>(
      run,
      profileMessages(assistant.profile, input),
      assistant.profile.schema,
      {
        ...assistant,
        ...assistant.profile,
        // Its own temperature when config.json gives one (lower: fewer inventions).
        temperature: assistant.profile.temperature ?? assistant.temperature,
        version,
        agent: AGENT,
        step: 'profile',
        input,
      },
    );
    const title =
      typeof answer?.title === 'string' ? cleanTitle(answer.title) : '';
    const bio = typeof answer?.bio === 'string' ? answer.bio.trim() : '';
    if (
      !title ||
      title.length > MAX_PROFILE_TITLE_CHARS ||
      !bio ||
      bio.length > MAX_PROFILE_BIO_CHARS
    ) {
      throw new ServiceUnavailableException(
        'O assistente respondeu de forma inválida. Tente de novo em instantes.',
      );
    }
    return { title, bio };
  }

  /** Any step, by name: the admin API's tests and eval. The input is already valid. */
  runStep(
    agent: AgentId,
    step: string,
    input: object,
    run: RunOptions,
  ): Promise<unknown> {
    switch (`${agent}/${step}`) {
      case 'story-assistant/slide':
        return this.draftSlide(input as SlideInput, run);
      case 'story-assistant/title':
        return this.draftTitle(input as TitleInput, run);
      case 'story-assistant/profile':
        return this.draftProfile(input as ProfileInput, run);
      default:
        throw new BadRequestException('Passo não encontrado.');
    }
  }

  /** The version in use, or the draft; a broken one is 503 for the app, 400 for a draft. */
  private async load(
    run: RunOptions,
  ): Promise<{ version: number; assistant: AssistantConfig }> {
    const { version, files } = run.files
      ? { version: run.version ?? 0, files: run.files }
      : await this.store.active(AGENT);
    try {
      return { version, assistant: await loadAssistant(files) };
    } catch (error) {
      if (!(error instanceof AssistantConfigError)) throw error;
      if (run.files) throw new BadRequestException(error.message);
      this.logger.error(`${AGENT}, version ${version}: ${error.message}`);
      throw new ServiceUnavailableException(
        'O assistente está mal configurado. Avise o suporte.',
      );
    }
  }

  private async complete<T>(
    run: RunOptions,
    messages: ChatMessage[],
    schema: object,
    call: CallInfo,
  ): Promise<T> {
    if (run.locale === 'en')
      messages = messages.map((message, index) =>
        index === 0 && message.role === 'system'
          ? { ...message, content: message.content + IN_ENGLISH }
          : message,
      );
    const started = Date.now();
    let reply: ModelReply = {};
    try {
      const response = await fetch(`${this.url}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages,
          temperature: call.temperature,
          max_tokens: call.maxTokens,
          response_format: { type: 'json_schema', json_schema: { schema } },
        }),
        signal: AbortSignal.timeout(call.timeoutMs),
      });
      if (!response.ok) throw new Error(`LLM answered ${response.status}`);
      const data = (await response.json()) as {
        model?: string;
        choices: { message: { content: string }; finish_reason?: string }[];
        usage?: ModelReply['usage'];
      };
      reply = {
        model: data.model,
        finishReason: data.choices[0]?.finish_reason,
        usage: data.usage,
      };
      reply.raw = JSON.parse(data.choices[0].message.content);
      const { answer } = splitNotes(reply.raw);
      this.finish(run, call, messages, started, reply);
      return answer as T;
    } catch (error) {
      this.logger.warn(`Assistant failed: ${(error as Error).message}`);
      this.finish(run, call, messages, started, reply, error as Error);
      throw new ServiceUnavailableException(
        'O assistente não respondeu. Tente de novo em instantes.',
      );
    }
  }

  /** Writes the call down and adds it to the run's trace. */
  private finish(
    run: RunOptions,
    call: CallInfo,
    messages: ChatMessage[],
    started: number,
    reply: ModelReply,
    error?: Error,
  ): void {
    const durationMs = Date.now() - started;
    const tokens = {
      promptTokens: reply.usage?.prompt_tokens,
      completionTokens: reply.usage?.completion_tokens,
    };
    const { answer, notes } = splitNotes(reply.raw);
    void this.store.record({
      agent: call.agent,
      step: call.step,
      version: call.version,
      source: run.source ?? 'app',
      status: !error
        ? 'ok'
        : error.name === 'TimeoutError'
          ? 'timeout'
          : 'error',
      durationMs,
      ...tokens,
      error: error?.message,
      model: reply.model,
      finishReason: reply.finishReason,
      confidence: notes.confidence,
      jobId: run.jobId,
      payload: {
        input: call.input,
        messages,
        answer,
        reasoning: notes.reasoning,
      },
    });
    run.trace?.push({
      step: call.step,
      messages,
      answer: reply.raw,
      durationMs,
      ...tokens,
      error: error?.message,
    });
  }
}
