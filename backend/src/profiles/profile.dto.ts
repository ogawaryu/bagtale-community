import { IsString, MaxLength } from 'class-validator';
import { USERNAME_MAX } from './username.js';

export const PROFILE_TITLE_MAX = 60;
export const PROFILE_BIO_MAX = 300;

/** What the adventurer writes on their page; blank falls back to the defaults. */
export class ProfileDto {
  @IsString({ message: 'Informe um título válido.' })
  @MaxLength(PROFILE_TITLE_MAX, {
    message: `Use um título de até ${PROFILE_TITLE_MAX} caracteres.`,
  })
  title: string;

  @IsString({ message: 'Informe uma descrição válida.' })
  @MaxLength(PROFILE_BIO_MAX, {
    message: `Use uma descrição de até ${PROFILE_BIO_MAX} caracteres.`,
  })
  bio: string;
}

/** A new username (`/p/<username>`); checked against the rules and the others in the service. */
export class UsernameDto {
  @IsString({ message: 'Informe o nome de usuário.' })
  @MaxLength(USERNAME_MAX + 10, { message: 'Nome de usuário longo demais.' })
  username: string;
}
