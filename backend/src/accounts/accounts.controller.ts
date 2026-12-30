import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Headers,
  HttpCode,
  Param,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { CurrentUser, Public } from '../auth/decorators.js';
import { clearSessionCookie } from '../auth/session-cookie.js';
import type { User } from '../users/user.js';
import { AccountsService } from './accounts.service.js';

class DeleteAccountDto {
  @IsString()
  @MinLength(1, { message: 'Informe sua senha.' })
  @MaxLength(128)
  password: string;
}

/** The adventurer deletes their own account, confirming with their password; signed out after. */
@Controller('account')
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly auth: AuthService,
  ) {}

  @Delete()
  @HttpCode(204)
  async remove(
    @CurrentUser() me: User,
    @Body() body: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    if (me.role !== 'adventurer')
      throw new ForbiddenException(
        'Contas de administração não são excluídas por aqui.',
      );
    if (!(await this.auth.checkPassword(me.id, body.password)))
      throw new UnauthorizedException('Senha incorreta.');
    await this.accounts.deleteAccount(me.id);
    clearSessionCookie(response);
  }
}

/** Whether `sent` is the admin API's token (ADMIN_API_TOKEN), in constant time. */
function sameSecret(sent: string | undefined, expected: string | undefined) {
  if (!sent || !expected) return false;
  const hash = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(sent), hash(expected));
}

/**
 * The admin API deletes an account, with its token (ADMIN_API_TOKEN).
 */
@Public()
@Controller('internal/accounts')
export class InternalAccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly config: ConfigService,
  ) {}

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id') id: string,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<void> {
    const sent = authorization?.startsWith('Bearer ')
      ? authorization.slice(7)
      : undefined;
    if (!sameSecret(sent, this.config.get<string>('ADMIN_API_TOKEN')))
      throw new UnauthorizedException();
    await this.accounts.deleteAccount(id);
  }
}
