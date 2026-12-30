import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  MAX_ANSWER_CHARS,
  MAX_PLACE_CHARS,
  MAX_PREVIOUS_CHARS,
  MAX_PROFILE_BIO_CHARS,
  MAX_PROFILE_TITLE_CHARS,
  MAX_SLIDE_ANSWER_CHARS,
  MAX_SLIDE_TEXT_CHARS,
  MAX_TITLE_CHARS,
} from './assistant.constants.js';

/**
 * An agent's files by their path in its folder (`config.json`, `slide/system.md`,
 * `slide/examples/01-chegada.json`...): what the repository's folder holds and what each version in
 * the database (`assistant_versions`) stores. The loaders below read and check them.
 */
export type AgentFiles = Record<string, string>;

/** Only these go into an agent: its README documents the folder and isn't part of it. */
const AGENT_FILE = /\.(md|json)$/;

/** Every `.md` and `.json` in the folder and under it, by path; the README stays out. */
export async function readAgentFolder(dir: string): Promise<AgentFiles> {
  let entries: string[];
  try {
    entries = await readdir(dir, { recursive: true });
  } catch {
    throw new AssistantConfigError(`${dir}: can't read the folder.`);
  }
  const files: AgentFiles = {};
  for (const entry of entries.sort()) {
    const path = entry.split('\\').join('/');
    if (!AGENT_FILE.test(path) || path === 'README.md') continue;
    files[path] = await readFile(join(dir, entry), 'utf8');
  }
  return files;
}

/** The files themselves, or a folder to read them from (the tests and the defaults). */
export type AgentSource = AgentFiles | string;

/**
 * The story assistant's behavior, from its files (`agents/story-assistant`, see its README):
 * instructions, examples and answer format in `.md` and `.json` files anyone can edit.
 */
export interface AssistantConfig {
  temperature: number;
  timeoutMs: number;
  slide: StepPrompt<SlideExample>;
  title: StepPrompt<TitleExample>;
  profile: StepPrompt<ProfileExample>;
}

export interface StepPrompt<Example> {
  system: string;
  /** JSON schema the model's answer must fit; llama.cpp enforces it. */
  schema: object;
  examples: Example[];
  maxTokens: number;
  /** This step's own temperature, when it differs from the folder's. */
  temperature?: number;
}

/** What the adventurer gives for a slide. */
export interface SlideInput {
  title: string;
  place?: string;
  /** The experience at that point and what makes it special. */
  answers: {
    experience: string;
    special: string;
  };
  previous?: string;
  /** The story's trip: destination, main experience and what makes it special. */
  trip?: TripAnswers;
}

export interface TripAnswers {
  destination: string;
  highlight: string;
  special: string;
}

export interface SlideExample {
  input: SlideInput;
  output: { text: string };
}

/** What the adventurer tells about the trip for the assistant to suggest a story title. */
export interface TitleInput {
  answers: TripAnswers;
}

/** An adventurer and the stories they made, for their page's title and description. */
export interface ProfileInput {
  name: string;
  stories: Array<{
    title: string;
    destination?: string;
    highlight?: string;
    special?: string;
  }>;
}

export interface ProfileExample {
  input: ProfileInput;
  output: { title: string; bio: string };
}

export interface TitleExample {
  input: TitleInput;
  output: { title: string };
}

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

/** A file in the folder that's missing or wrong; the message names it. */
export class AssistantConfigError extends Error {}

export async function loadAssistant(
  source: AgentSource,
): Promise<AssistantConfig> {
  const dir =
    typeof source === 'string' ? await readAgentFolder(source) : source;
  const config = readJson(dir, 'config.json');
  const number = (value: unknown, what: string) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
      throw new AssistantConfigError(
        `config.json: ${what} must be a positive number.`,
      );
    return value;
  };
  const slide = (config.slide ?? {}) as Record<string, unknown>;
  const title = (config.title ?? {}) as Record<string, unknown>;
  const profile = (config.profile ?? {}) as Record<string, unknown>;

  const schema = readJson(dir, 'slide/schema.json');
  if (!isStringSchema(schema, 'text', MAX_SLIDE_TEXT_CHARS))
    throw new AssistantConfigError(
      'slide/schema.json: must define a required text string with coherent length bounds.',
    );
  const titleSchema = readJson(dir, 'title/schema.json');
  if (!isStringSchema(titleSchema, 'title', MAX_TITLE_CHARS))
    throw new AssistantConfigError(
      'title/schema.json: must define a required title string with coherent length bounds.',
    );
  const profileSchema = readJson(dir, 'profile/schema.json');
  if (
    !isStringSchema(profileSchema, 'title', MAX_PROFILE_TITLE_CHARS) ||
    !isStringSchema(profileSchema, 'bio', MAX_PROFILE_BIO_CHARS)
  )
    throw new AssistantConfigError(
      'profile/schema.json: must define required title and bio strings with coherent length bounds.',
    );

  return {
    // 0 is a valid temperature (always the likeliest answer).
    temperature:
      config.temperature === 0 ? 0 : number(config.temperature, 'temperature'),
    timeoutMs: number(config.timeoutMs, 'timeoutMs'),
    slide: {
      system: readText(dir, 'slide/system.md'),
      schema,
      examples: readExamples(dir, 'slide', isSlideExample),
      maxTokens: number(slide.maxTokens, 'slide.maxTokens'),
    },
    title: {
      system: readText(dir, 'title/system.md'),
      schema: titleSchema,
      examples: readExamples(dir, 'title', isTitleExample),
      maxTokens: number(title.maxTokens, 'title.maxTokens'),
    },
    profile: {
      system: readText(dir, 'profile/system.md'),
      schema: profileSchema,
      examples: readExamples(dir, 'profile', isProfileExample),
      maxTokens: number(profile.maxTokens, 'profile.maxTokens'),
      ...(typeof profile.temperature === 'number'
        ? { temperature: profile.temperature }
        : {}),
    },
  };
}

/** The page prompt: instruction, each example as a request and its answer, then the adventurer. */
export function profileMessages(
  prompt: StepPrompt<ProfileExample>,
  input: ProfileInput,
): ChatMessage[] {
  const request = (value: ProfileInput) => JSON.stringify(value, null, 2);
  return [
    { role: 'system', content: prompt.system },
    ...prompt.examples.flatMap((example): ChatMessage[] => [
      { role: 'user', content: request(example.input) },
      { role: 'assistant', content: JSON.stringify(example.output) },
    ]),
    { role: 'user', content: request(input) },
  ];
}

/** The title prompt: instruction, each example as a request and its answer, then the trip. */
export function titleMessages(
  prompt: StepPrompt<TitleExample>,
  input: TitleInput,
): ChatMessage[] {
  return [
    { role: 'system', content: prompt.system },
    ...prompt.examples.flatMap((example): ChatMessage[] => [
      { role: 'user', content: titleRequest(example.input) },
      { role: 'assistant', content: JSON.stringify(example.output) },
    ]),
    { role: 'user', content: titleRequest(input) },
  ];
}

function titleRequest(input: TitleInput): string {
  return JSON.stringify(
    {
      answers: {
        destination: input.answers.destination.trim(),
        highlight: input.answers.highlight.trim(),
        special: input.answers.special.trim(),
      },
    },
    null,
    2,
  );
}

/** The slide prompt: instruction, each example as a request and its answer, then the slide. */
export function slideMessages(
  prompt: StepPrompt<SlideExample>,
  input: SlideInput,
): ChatMessage[] {
  return [
    { role: 'system', content: prompt.system },
    ...prompt.examples.flatMap((example): ChatMessage[] => [
      { role: 'user', content: slideRequest(example.input) },
      { role: 'assistant', content: JSON.stringify(example.output) },
    ]),
    { role: 'user', content: slideRequest(input) },
  ];
}

// Examples and real requests go through the same function, so they always look alike.
function slideRequest(input: SlideInput): string {
  const place = input.place?.trim();
  const previous = input.previous?.trim();
  const trip = input.trip && tripFields(input.trip);
  return JSON.stringify(
    {
      ...(trip && Object.keys(trip).length ? { trip } : {}),
      title: input.title.trim(),
      ...(place ? { place } : {}),
      answers: {
        experience: input.answers.experience.trim(),
        special: input.answers.special.trim(),
      },
      ...(previous ? { previous } : {}),
    },
    null,
    2,
  );
}

/** An object schema with a required string `field` bounded within 1..`max` characters. */
/** The trip's nonblank answers, trimmed. */
function tripFields(trip: TripAnswers): Partial<TripAnswers> {
  return Object.fromEntries(
    (['destination', 'highlight', 'special'] as const)
      .map((key) => [key, trip[key]?.trim() ?? ''] as const)
      .filter(([, value]) => value),
  );
}

function isStringSchema(
  schema: Record<string, unknown>,
  field: string,
  max: number,
): boolean {
  if (schema.type !== 'object') return false;
  if (!Array.isArray(schema.required) || !schema.required.includes(field))
    return false;
  if (!isRecord(schema.properties)) return false;
  const text = schema.properties[field];
  if (!isRecord(text) || text.type !== 'string') return false;
  return (
    Number.isInteger(text.minLength) &&
    Number.isInteger(text.maxLength) &&
    (text.minLength as number) >= 1 &&
    (text.maxLength as number) >= (text.minLength as number) &&
    (text.maxLength as number) <= max
  );
}

export function readText(files: AgentFiles, file: string): string {
  const content = files[file];
  if (typeof content !== 'string')
    throw new AssistantConfigError(`${file}: can't read the file.`);
  const text = content.trim();
  if (!text) throw new AssistantConfigError(`${file}: the file is empty.`);
  return text;
}

export function readJson(
  files: AgentFiles,
  file: string,
): Record<string, unknown> {
  const text = readText(files, file);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new AssistantConfigError(
      `${file}: invalid JSON (${(error as Error).message}).`,
    );
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new AssistantConfigError(`${file}: must be a JSON object.`);
  return value as Record<string, unknown>;
}

/** Every `.json` in `<step>/examples`, by file name; there may be none. */
export function readExamples<Example>(
  files: AgentFiles,
  step: string,
  isExample: (
    value: Record<string, unknown>,
  ) => value is Example & Record<string, unknown>,
): Example[] {
  const folder = `${step}/examples/`;
  const examples: Example[] = [];
  for (const file of Object.keys(files)
    .filter((path) => path.startsWith(folder) && path.endsWith('.json'))
    .filter((path) => !path.slice(folder.length).includes('/'))
    .sort()) {
    const example = readJson(files, file);
    if (!isExample(example))
      throw new AssistantConfigError(
        `${file}: doesn't follow the example format in the README.`,
      );
    examples.push(example);
  }
  return examples;
}

export const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

export function isSlideExample(
  value: Record<string, unknown>,
): value is SlideExample & Record<string, unknown> {
  if (!isRecord(value.input) || !isRecord(value.output)) return false;
  const input = value.input;
  const output = value.output;
  return (
    isBoundedText(input.title, MAX_TITLE_CHARS) &&
    isOptionalBoundedString(input.place, MAX_PLACE_CHARS) &&
    isOptionalBoundedString(input.previous, MAX_PREVIOUS_CHARS) &&
    (input.trip === undefined || isTripAnswers(input.trip)) &&
    typeof input.answers === 'object' &&
    input.answers !== null &&
    isSlideAnswers(input.answers as Record<string, unknown>) &&
    isBoundedText(output.text, MAX_SLIDE_TEXT_CHARS)
  );
}

function isTripAnswers(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return [value.destination, value.highlight, value.special].every(
    (answer) => typeof answer === 'string' && answer.length <= MAX_ANSWER_CHARS,
  );
}

export function isProfileExample(
  value: Record<string, unknown>,
): value is ProfileExample & Record<string, unknown> {
  if (!isRecord(value.input) || !isRecord(value.output)) return false;
  const { name, stories } = value.input;
  return (
    isBoundedText(name, 80) &&
    Array.isArray(stories) &&
    stories.every(
      (story) =>
        isRecord(story) &&
        isBoundedText(story.title, MAX_TITLE_CHARS) &&
        ['destination', 'highlight', 'special'].every((key) =>
          isOptionalBoundedString(story[key], MAX_ANSWER_CHARS),
        ),
    ) &&
    isBoundedText(value.output.title, MAX_PROFILE_TITLE_CHARS) &&
    isBoundedText(value.output.bio, MAX_PROFILE_BIO_CHARS)
  );
}

export function isTitleExample(
  value: Record<string, unknown>,
): value is TitleExample & Record<string, unknown> {
  if (!isRecord(value.input) || !isRecord(value.output)) return false;
  const answers = value.input.answers;
  if (!isRecord(answers)) return false;
  const fields = [answers.destination, answers.highlight, answers.special];
  return (
    fields.every(
      (answer) =>
        typeof answer === 'string' && answer.length <= MAX_ANSWER_CHARS,
    ) &&
    fields.some(isText) &&
    isBoundedText(value.output.title, MAX_TITLE_CHARS)
  );
}

function isSlideAnswers(value: Record<string, unknown>): boolean {
  const answers = [value.experience, value.special];
  return (
    answers.every(
      (answer) =>
        typeof answer === 'string' && answer.length <= MAX_SLIDE_ANSWER_CHARS,
    ) && answers.some(isText)
  );
}

function isOptionalBoundedString(value: unknown, maxLength: number): boolean {
  return (
    value === undefined ||
    (typeof value === 'string' && value.length <= maxLength)
  );
}

function isBoundedText(value: unknown, maxLength: number): value is string {
  return isText(value) && value.length <= maxLength;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
