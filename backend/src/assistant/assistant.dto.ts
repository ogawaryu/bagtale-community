import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import {
  CALL_OUTCOMES,
  type CallOutcome,
  MAX_ANSWER_CHARS,
  MAX_PLACE_CHARS,
  MAX_PREVIOUS_CHARS,
  MAX_PROFILE_STORIES,
  MAX_SLIDE_ANSWER_CHARS,
  MAX_TITLE_CHARS,
} from './assistant.constants.js';

export {
  MAX_ANSWER_CHARS,
  MAX_PLACE_CHARS,
  MAX_PREVIOUS_CHARS,
  MAX_SLIDE_ANSWER_CHARS,
  MAX_TITLE_CHARS,
} from './assistant.constants.js';

// Small on purpose: everything goes into the model's prompt, and on CPU each token costs
// time. Mirrored in frontend/src/lib/assistant.ts: change both together.

export class SlideDraftAnswersDto {
  @IsString({ message: 'Conte qual foi a sua experiência nesse ponto.' })
  @MaxLength(MAX_SLIDE_ANSWER_CHARS, {
    message: `Use respostas de até ${MAX_SLIDE_ANSWER_CHARS} caracteres.`,
  })
  experience: string;

  @IsString({ message: 'Conte o que torna esse ponto especial.' })
  @MaxLength(MAX_SLIDE_ANSWER_CHARS, {
    message: `Use respostas de até ${MAX_SLIDE_ANSWER_CHARS} caracteres.`,
  })
  special: string;
}

/** The trip's three answers: a story title comes from them, and they give slides context. */
export class StoryTitleDraftAnswersDto {
  @IsString({ message: 'Conte qual é o destino.' })
  @MaxLength(MAX_ANSWER_CHARS, {
    message: `Use respostas de até ${MAX_ANSWER_CHARS} caracteres.`,
  })
  destination: string;

  @IsString({ message: 'Conte a experiência principal.' })
  @MaxLength(MAX_ANSWER_CHARS, {
    message: `Use respostas de até ${MAX_ANSWER_CHARS} caracteres.`,
  })
  highlight: string;

  @IsString({ message: 'Conte o que torna o lugar especial.' })
  @MaxLength(MAX_ANSWER_CHARS, {
    message: `Use respostas de até ${MAX_ANSWER_CHARS} caracteres.`,
  })
  special: string;
}

/** A slide-writing request with the adventurer's two answers about that point. */
export class SlideDraftDto {
  @IsString()
  @Length(1, MAX_TITLE_CHARS, {
    message: `Use um título de até ${MAX_TITLE_CHARS} caracteres.`,
  })
  @Matches(/\S/, { message: 'Informe o título do slide.' })
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_PLACE_CHARS, {
    message: `Use um lugar de até ${MAX_PLACE_CHARS} caracteres.`,
  })
  place?: string;

  @ValidateNested()
  @Type(() => SlideDraftAnswersDto)
  @ValidateBy({
    name: 'hasAtLeastOneSlideAnswer',
    validator: {
      validate: (value: unknown) => {
        if (!(value instanceof SlideDraftAnswersDto)) return false;
        return [value.experience, value.special].some(
          (answer) => typeof answer === 'string' && answer.trim().length > 0,
        );
      },
      defaultMessage: () =>
        'Responda pelo menos uma pergunta sobre esse ponto.',
    },
  })
  answers: SlideDraftAnswersDto;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_PREVIOUS_CHARS)
  previous?: string;

  /** The story's trip answers, as context for every slide. */
  @IsOptional()
  @ValidateNested()
  @Type(() => StoryTitleDraftAnswersDto)
  trip?: StoryTitleDraftAnswersDto;
}

/** A story-title request: the destination, the main experience and what makes it special. */
export class StoryTitleDraftDto {
  @ValidateNested()
  @Type(() => StoryTitleDraftAnswersDto)
  @ValidateBy({
    name: 'hasAtLeastOneTitleAnswer',
    validator: {
      validate: (value: unknown) => {
        if (!(value instanceof StoryTitleDraftAnswersDto)) return false;
        return [value.destination, value.highlight, value.special].some(
          (answer) => typeof answer === 'string' && answer.trim().length > 0,
        );
      },
      defaultMessage: () => 'Responda pelo menos uma pergunta sobre a viagem.',
    },
  })
  answers: StoryTitleDraftAnswersDto;
}

/** A story on the adventurer's page: its title and trip answers. */
class ProfileStoryDto {
  @IsString()
  @Length(1, MAX_TITLE_CHARS)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_ANSWER_CHARS)
  destination?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_ANSWER_CHARS)
  highlight?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_ANSWER_CHARS)
  special?: string;
}

/**
 * An adventurer's page request, as the backend builds it from their stories (POST
 * /assistant/profile takes no body): only the admin API's tests send one.
 */
export class ProfileDraftDto {
  @IsString()
  @Length(1, 80)
  name: string;

  @IsArray()
  @ArrayMaxSize(MAX_PROFILE_STORIES)
  @ValidateNested({ each: true })
  @Type(() => ProfileStoryDto)
  stories: ProfileStoryDto[];
}

/** What the person did with a suggestion: used as it came, edited, or thrown away. */
export class AssistantFeedbackDto {
  @IsIn(CALL_OUTCOMES)
  outcome: CallOutcome;
}
