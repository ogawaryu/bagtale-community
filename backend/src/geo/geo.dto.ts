import { Type } from 'class-transformer';
import {
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';

export const MIN_QUERY_CHARS = 3;
export const MAX_QUERY_CHARS = 80;

/** A city or neighborhood search; `session` groups the keystrokes of one search. */
export class GeoSearchDto {
  @IsString()
  @Length(MIN_QUERY_CHARS, MAX_QUERY_CHARS, {
    message: `Digite de ${MIN_QUERY_CHARS} a ${MAX_QUERY_CHARS} letras para buscar.`,
  })
  q: string;

  @IsUUID('4', { message: 'Busca inválida.' })
  session: string;

  /** Where the map is looking, when zoomed in on a city. */
  @IsOptional()
  @Type(() => Number)
  @IsLongitude({ message: 'Informe uma longitude válida.' })
  lng?: number;

  @ValidateIf((dto: GeoSearchDto) => dto.lng !== undefined)
  @Type(() => Number)
  @IsLatitude({ message: 'Informe uma latitude válida.' })
  lat?: number;
}

/** The place at a point, to name a new slide. */
export class GeoReverseDto {
  @Type(() => Number)
  @IsLongitude({ message: 'Informe uma longitude válida.' })
  lng: number;

  @Type(() => Number)
  @IsLatitude({ message: 'Informe uma latitude válida.' })
  lat: number;
}
