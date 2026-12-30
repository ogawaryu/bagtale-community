import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import {
  ALLOW_UNCONFIRMED,
  IS_PUBLIC,
  type AuthedRequest,
} from './decorators.js';

export const EMAIL_UNCONFIRMED = 'email_unconfirmed';
import { readSessionCookie } from './session-cookie.js';

/**
 * Registered globally: every route needs a signed-in adventurer unless marked @Public(), with a
 * confirmed e-mail unless marked @AllowUnconfirmed().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets))
      return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = readSessionCookie(request);
    const user = token ? await this.auth.authenticate(token) : null;
    if (!user) throw new UnauthorizedException('Faça login para continuar.');
    request.user = user;
    if (
      !user.emailVerifiedAt &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_UNCONFIRMED, targets)
    )
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Confirme seu e-mail para continuar.',
        code: EMAIL_UNCONFIRMED,
      });
    return true;
  }
}
