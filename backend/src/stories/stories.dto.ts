import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SLIDE_ANSWER_MAX,
  SLIDE_PLACE_MAX,
  SLIDE_TEXT_MAX,
  SLIDE_TITLE_MAX,
  STORY_TITLE_MAX,
  TRIP_ANSWER_MAX,
  LAYOUTS,
  MUSIC_THEMES,
  REPORT_MESSAGE_MAX,
  REPORT_REASONS,
  type MusicTheme,
  type StoryLayout,
  type Published,
  type ReportReason,
} from './story.js';

export class StoryTitleDto {
  @IsString({ message: 'Informe o título da história.' })
  @Length(1, STORY_TITLE_MAX, {
    message: `Use um título de até ${STORY_TITLE_MAX} caracteres.`,
  })
  @Matches(/\S/, { message: 'Informe o título da história.' })
  title: string;
}

/** The three answers about the trip, all required: the story's title and slides build on them. */
export class StoryTripDto {
  @IsString({ message: 'Conte qual é o destino ou lugar visitado.' })
  @Matches(/\S/, { message: 'Conte qual é o destino ou lugar visitado.' })
  @MaxLength(TRIP_ANSWER_MAX, {
    message: `Use respostas de até ${TRIP_ANSWER_MAX} caracteres.`,
  })
  destination: string;

  @IsString({ message: 'Conte a experiência, atração ou atividade principal.' })
  @Matches(/\S/, {
    message: 'Conte a experiência, atração ou atividade principal.',
  })
  @MaxLength(TRIP_ANSWER_MAX, {
    message: `Use respostas de até ${TRIP_ANSWER_MAX} caracteres.`,
  })
  highlight: string;

  @IsString({ message: 'Conte o que torna esse lugar especial.' })
  @Matches(/\S/, { message: 'Conte o que torna esse lugar especial.' })
  @MaxLength(TRIP_ANSWER_MAX, {
    message: `Use respostas de até ${TRIP_ANSWER_MAX} caracteres.`,
  })
  special: string;
}

/** A new story: its title (suggested by the assistant from the trip) and the trip itself. */
export class StoryCreateDto extends StoryTitleDto {
  @ValidateNested()
  @Type(() => StoryTripDto)
  @IsDefined({ message: 'Conte um pouco da viagem.' })
  trip: StoryTripDto;
}

/**
 * What the adventurer answered for the slide's "Gerar com IA" (both may be blank): kept so the
 * text can be written again.
 */
export class SlideAnswersDto {
  @IsString({ message: 'Conte qual foi a sua experiência nesse ponto.' })
  @MaxLength(SLIDE_ANSWER_MAX, {
    message: `Use respostas de até ${SLIDE_ANSWER_MAX} caracteres.`,
  })
  experience: string;

  @IsString({ message: 'Conte o que torna esse ponto especial.' })
  @MaxLength(SLIDE_ANSWER_MAX, {
    message: `Use respostas de até ${SLIDE_ANSWER_MAX} caracteres.`,
  })
  special: string;
}

export class SlideDto {
  @IsString({ message: 'Informe o título do slide.' })
  @Length(1, SLIDE_TITLE_MAX, {
    message: `Use um título de até ${SLIDE_TITLE_MAX} caracteres.`,
  })
  @Matches(/\S/, { message: 'Informe o título do slide.' })
  title: string;

  @IsOptional()
  @IsString({ message: 'Informe um lugar válido.' })
  @MaxLength(SLIDE_PLACE_MAX, {
    message: `Use um lugar de até ${SLIDE_PLACE_MAX} caracteres.`,
  })
  place?: string;

  @IsLongitude({ message: 'Informe uma longitude válida.' })
  lng: number;

  @IsLatitude({ message: 'Informe uma latitude válida.' })
  lat: number;

  /** The dialog box's text; blank while the story is being put together, required to publish. */
  @IsString({ message: 'Informe o texto do slide.' })
  @MaxLength(SLIDE_TEXT_MAX, {
    message: `Use um texto de até ${SLIDE_TEXT_MAX} caracteres.`,
  })
  text: string;

  @ValidateNested()
  @Type(() => SlideAnswersDto)
  @IsDefined({ message: 'Informe as respostas do slide.' })
  answers: SlideAnswersDto;
}

/** What the admin API edits on any slide: its title, place and text (the pin stays). */
export class SlideTextDto {
  @IsString({ message: 'Informe o título do slide.' })
  @Length(1, SLIDE_TITLE_MAX, {
    message: `Use um título de até ${SLIDE_TITLE_MAX} caracteres.`,
  })
  @Matches(/\S/, { message: 'Informe o título do slide.' })
  title: string;

  @IsOptional()
  @IsString({ message: 'Informe um lugar válido.' })
  @MaxLength(SLIDE_PLACE_MAX, {
    message: `Use um lugar de até ${SLIDE_PLACE_MAX} caracteres.`,
  })
  place?: string;

  @IsString({ message: 'Informe o texto do slide.' })
  @MaxLength(SLIDE_TEXT_MAX, {
    message: `Use um texto de até ${SLIDE_TEXT_MAX} caracteres.`,
  })
  text: string;
}

export class SlideOrderDto {
  @IsArray({ message: 'Informe a ordem dos slides.' })
  @ArrayMaxSize(30, { message: 'Uma história pode ter no máximo 30 slides.' })
  @IsUUID('4', { each: true, message: 'Informe slides válidos.' })
  ids: string[];
}

/** How a story is published: for friends (signed in) or for anyone with the link. */
export class PublishDto {
  @IsOptional()
  @IsIn(['friends', 'public'], {
    message: 'Escolha publicar só para quem tem conta ou para todos.',
  })
  visibility?: Published;
}

/** "Denunciar" on a published story. */
export class StoryReportDto {
  @IsIn(REPORT_REASONS, { message: 'Escolha o motivo da denúncia.' })
  reason: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(REPORT_MESSAGE_MAX, {
    message: `Use até ${REPORT_MESSAGE_MAX} caracteres.`,
  })
  message?: string;
}

/** The player's theme ("Música" in the editor). */
export class StoryMusicDto {
  @IsIn(MUSIC_THEMES, { message: 'Escolha um tema musical válido.' })
  music: MusicTheme;
}

/** How the player shows the story ("Visualização" in the editor). */
export class StoryLayoutDto {
  @IsIn(LAYOUTS, { message: 'Escolha uma visualização válida.' })
  layout: StoryLayout;
}
