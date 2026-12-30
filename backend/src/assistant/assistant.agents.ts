import {
  type AgentFiles,
  AssistantConfigError,
  loadAssistant,
  readJson,
} from './assistant.config.js';
import {
  ProfileDraftDto,
  SlideDraftDto,
  StoryTitleDraftDto,
} from './assistant.dto.js';

/** One step of an agent: a call to the model with its own prompt, schema and examples. */
export interface AgentStep {
  name: string;
  /** Validates what a test from the admin API sends, like the app's own requests. */
  dto: new () => object;
  /** A ready input to try the step with, from its first example. */
  sample(files: AgentFiles): object | null;
}

/** One case of an agent's eval: the steps it runs, in order, each with its input. */
export interface EvalCase {
  label: string;
  steps: { step: string; input: object }[];
}

export interface AgentDefinition {
  name: string;
  description: string;
  /** The env var with its folder, and the folder by default (relative to backend/). */
  dirEnv: string;
  defaultDir: string;
  /** Throws AssistantConfigError, naming the file, when the files are wrong. */
  check(files: AgentFiles): Promise<unknown>;
  steps: Record<string, AgentStep>;
  /** Its eval's cases, from `eval/cases.json`; none when it has no such file. */
  evalCases(files: AgentFiles): EvalCase[];
}

/** This project, as the admin API knows it: it checks it's talking to the right backend. */
export const PROJECT = 'bagtale';

/** Every agent of this project, by id (its folder's name in agents/). */
export const AGENTS = {
  'story-assistant': {
    name: 'Assistente de histórias',
    description:
      'Escreve o texto de cada slide, sugere o título da história e a página do aventureiro.',
    dirEnv: 'ASSISTANT_DIR',
    defaultDir: '../agents/story-assistant',
    check: loadAssistant,
    steps: {
      slide: {
        name: 'Slide',
        dto: SlideDraftDto,
        sample: (files) => exampleInput(files, 'slide'),
      },
      title: {
        name: 'Título',
        dto: StoryTitleDraftDto,
        sample: (files) => exampleInput(files, 'title'),
      },
      profile: {
        name: 'Página do aventureiro',
        dto: ProfileDraftDto,
        sample: (files) => exampleInput(files, 'profile'),
      },
    },
    evalCases: stepCases,
  },
} as const satisfies Record<string, AgentDefinition>;

export type AgentId = keyof typeof AGENTS;

export const isAgent = (id: string): id is AgentId => Object.hasOwn(AGENTS, id);

export function agentDefinition(id: AgentId): AgentDefinition {
  return AGENTS[id];
}

/** A step's first example's `input`, or null when it has none (or it isn't valid JSON). */
function exampleInput(files: AgentFiles, step: string): object | null {
  const file = Object.keys(files)
    .filter((path) => path.startsWith(`${step}/examples/`))
    .sort()[0];
  if (!file) return null;
  try {
    const input = readJson(files, file).input;
    return typeof input === 'object' && input !== null ? input : null;
  } catch {
    return null;
  }
}

/** `eval/cases.json`: a list of cases; none when the agent has no such file. */
export function readCases(files: AgentFiles): Record<string, unknown>[] {
  if (!('eval/cases.json' in files)) return [];
  let cases: unknown;
  try {
    cases = JSON.parse(files['eval/cases.json']);
  } catch (error) {
    throw new AssistantConfigError(
      `eval/cases.json: invalid JSON (${(error as Error).message}).`,
    );
  }
  if (
    !Array.isArray(cases) ||
    !cases.every((item) => typeof item === 'object' && item !== null)
  )
    throw new AssistantConfigError(
      'eval/cases.json: must be a list of objects.',
    );
  return cases as Record<string, unknown>[];
}

/** The usual eval format: `{ label, step, input }` each, one step per case. */
function stepCases(files: AgentFiles): EvalCase[] {
  return readCases(files).map((item, i) => ({
    label: typeof item.label === 'string' ? item.label : `Caso ${i + 1}`,
    steps: [{ step: String(item.step), input: item.input as object }],
  }));
}
