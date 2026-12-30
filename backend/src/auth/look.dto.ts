import { Type } from 'class-transformer';
import { IsDefined, IsIn, ValidateNested } from 'class-validator';
import {
  ACCESSORIES,
  BODIES,
  HAIR_COLORS,
  HATS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SHOES_COLORS,
  type Look,
} from '../users/user.js';

export class LookDto implements Look {
  @IsIn(BODIES, { message: 'Escolha um tipo de corpo válido.' })
  body: Look['body'];

  @IsIn(SHIRT_COLORS, { message: 'Escolha uma cor de camiseta válida.' })
  shirt: Look['shirt'];

  @IsIn(HAIR_COLORS, { message: 'Escolha uma cor de cabelo válida.' })
  hair: Look['hair'];

  @IsIn(PANTS_COLORS, { message: 'Escolha uma cor de calça válida.' })
  pants: Look['pants'];

  @IsIn(SHOES_COLORS, { message: 'Escolha uma cor de tênis válida.' })
  shoes: Look['shoes'];

  @IsIn(HATS, { message: 'Escolha um chapéu válido.' })
  hat: Look['hat'];

  @IsIn(ACCESSORIES, { message: 'Escolha um acessório válido.' })
  accessory: Look['accessory'];
}

export class UpdateLookDto {
  @IsDefined({ message: 'Informe a aparência do personagem.' })
  @ValidateNested()
  @Type(() => LookDto)
  look: LookDto;
}
