import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  validate,
} from 'class-validator';
import { Public } from '../auth/decorators.js';
import { assertServiceToken } from '../auth/service-token.js';
import {
  AGENTS,
  PROJECT,
  type AgentId,
  agentDefinition,
  isAgent,
} from './assistant.agents.js';
import { type AgentFiles, AssistantConfigError } from './assistant.config.js';
import {
  AssistantEval,
  EVAL_SOURCES,
  type EvalSource,
  type EvalStatus,
} from './assistant.eval.js';
import { AssistantService, type CallTrace } from './assistant.service.js';
import { AssistantStore } from './assistant.store.js';

class SaveVersionDto {
  @IsObject()
  files: AgentFiles;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  /** Who saved it: the admin API admin's name. */
  @IsString()
  @MaxLength(120)
  admin: string;
}

class TryDto {
  /** A draft's files; the version in use when absent. */
  @IsOptional()
  @IsObject()
  files?: AgentFiles;

  @IsString()
  step: string;

  @IsObject()
  input: object;
}

class EvalDto {
  @IsOptional()
  @IsObject()
  files?: AgentFiles;

  @IsOptional()
  @IsIn(EVAL_SOURCES)
  source?: EvalSource;
}

/**
 * The AI assistants in the admin API (ADMIN_API_TOKEN): list the agents, read the repository's files, save a version (checked like the
 * assistant reads it), try a step and run the eval, on the version in use or a draft. The admin API
 * reads the versions and the calls straight from the database.
 */
@Public()
@Controller('internal/assistants')
export class InternalAssistantsController {
  constructor(
    private readonly config: ConfigService,
    private readonly store: AssistantStore,
    private readonly assistant: AssistantService,
    private readonly evals: AssistantEval,
  ) {}

  /** This project and every agent with its steps, a ready input for each, and the version in use. */
  @Get()
  async list(@Headers('authorization') authorization?: string) {
    this.authorize(authorization);
    const agents = await Promise.all(
      (Object.keys(AGENTS) as AgentId[]).map(async (id) => {
        const definition = agentDefinition(id);
        const { version, files } = await this.store.active(id);
        return {
          id,
          name: definition.name,
          description: definition.description,
          version,
          steps: Object.entries(definition.steps).map(([step, info]) => ({
            id: step,
            name: info.name,
            sample: info.sample(files),
          })),
          evalCases: safeCount(() => definition.evalCases(files).length),
        };
      }),
    );
    return { project: PROJECT, agents };
  }

  /** The repository's files: what "Carregar padrão do repositório" brings into the editor. */
  @Get(':agent/default')
  async defaults(
    @Param('agent') agent: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ files: AgentFiles }> {
    this.authorize(authorization);
    return { files: await this.store.defaults(this.agent(agent)) };
  }

  /** Saves the files as the agent's next version, in use from the next call; 400 names what's wrong. */
  @Post(':agent/versions')
  async save(
    @Param('agent') agent: string,
    @Body() body: SaveVersionDto,
    @Headers('authorization') authorization?: string,
  ): Promise<{ version: number }> {
    this.authorize(authorization);
    try {
      const version = await this.store.save(
        this.agent(agent),
        body.files,
        body.note ?? null,
        body.admin,
      );
      return { version };
    } catch (error) {
      if (error instanceof AssistantConfigError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  /**
   * Runs one step now (no queue: it's one admin waiting), on a draft or the version in use, and
   * answers the result with what went to the model and what came back.
   */
  @Post(':agent/try')
  async try(
    @Param('agent') agent: string,
    @Body() body: TryDto,
    @Headers('authorization') authorization?: string,
  ): Promise<{ output?: unknown; error?: string; trace: CallTrace[] }> {
    this.authorize(authorization);
    const id = this.agent(agent);
    const input = await this.input(id, body.step, body.input);
    const trace: CallTrace[] = [];
    const active = body.files ? null : await this.store.active(id);
    try {
      const output = await this.assistant.runStep(id, body.step, input, {
        files: body.files ?? active!.files,
        version: active?.version ?? 0,
        source: 'backoffice',
        trace,
      });
      return { output, trace };
    } catch (error) {
      // A draft that doesn't load is the admin's to fix (400); the model failing is a result.
      if (error instanceof BadRequestException) throw error;
      return { error: trace.at(-1)?.error ?? (error as Error).message, trace };
    }
  }

  /** Queues the eval (cases.json, the dataset or both) on a draft or the version in use; the admin API polls its status. */
  @Post(':agent/eval')
  async eval(
    @Param('agent') agent: string,
    @Body() body: EvalDto,
    @Headers('authorization') authorization?: string,
  ): Promise<{ jobId: string }> {
    this.authorize(authorization);
    const id = this.agent(agent);
    try {
      if (body.files) await agentDefinition(id).check(body.files);
      return { jobId: await this.evals.add(id, body.files, body.source) };
    } catch (error) {
      if (error instanceof AssistantConfigError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Get('eval/:jobId')
  evalStatus(
    @Param('jobId') jobId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<EvalStatus> {
    this.authorize(authorization);
    return this.evals.status(jobId);
  }

  private authorize(authorization: string | undefined): void {
    assertServiceToken(
      authorization,
      this.config.get<string>('ADMIN_API_TOKEN'),
    );
  }

  private agent(id: string): AgentId {
    if (!isAgent(id)) throw new NotFoundException('Agente não encontrado.');
    return id;
  }

  /** The step's input, validated with the same DTO as the app's own requests. */
  private async input(agent: AgentId, step: string, input: object) {
    const definition = agentDefinition(agent).steps[step];
    if (!definition) throw new BadRequestException('Passo não encontrado.');
    const value = plainToInstance(definition.dto, input);
    const errors = await validate(value, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) {
      const first = errors[0];
      const message =
        Object.values(first.constraints ?? {})[0] ??
        `Entrada inválida em "${first.property}".`;
      throw new BadRequestException(message);
    }
    return value;
  }
}

/** How many cases, or null when the agent's cases.json is broken (saving it shows why). */
function safeCount(count: () => number): number | null {
  try {
    return count();
  } catch {
    return null;
  }
}
