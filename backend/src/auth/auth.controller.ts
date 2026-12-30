import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import {
  Equals,
  IsEmail,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request, Response } from 'express';
import { toUserView, type User, type UserView } from '../users/user.js';
import { AuthService } from './auth.service.js';
import { AllowUnconfirmed, CurrentUser, Public } from './decorators.js';
import { EmailAuthService } from './email-auth.service.js';
import { UpdateLookDto } from './look.dto.js';
import { SignupService } from './signup.service.js';
import { clearSessionCookie, setSessionCookie } from './session-cookie.js';
import {
  MAX_PASSWORD_LENGTH,
  STRONG_PASSWORD,
  WEAK_PASSWORD_MESSAGE,
} from './password.js';
import {
  TERMS_OUTDATED_MESSAGE,
  TERMS_REQUIRED_MESSAGE,
  TERMS_VERSION,
} from './terms.js';

class LoginDto {
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(1, { message: 'Informe a senha.' })
  @MaxLength(128)
  password: string;
}

class NameDto {
  @IsString()
  @Length(1, 40, { message: 'Use um nome de 1 a 40 caracteres.' })
  @Matches(/\S/, { message: 'Informe o seu nome.' })
  name: string;
}

class SignupDto {
  @IsString()
  @Length(1, 40, { message: 'Use um nome de 1 a 40 caracteres.' })
  name: string;

  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254)
  email: string;

  @IsString()
  @Matches(STRONG_PASSWORD, { message: WEAK_PASSWORD_MESSAGE })
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;

  @Equals(true, { message: TERMS_REQUIRED_MESSAGE })
  acceptTerms: boolean;

  // The version the page showed: an old tab can't accept texts that changed since.
  @Equals(TERMS_VERSION, { message: TERMS_OUTDATED_MESSAGE })
  termsVersion: string;
}

/** The user's new password; being signed in is enough to change it. */
class ChangePasswordDto {
  @IsString()
  @Matches(STRONG_PASSWORD, { message: WEAK_PASSWORD_MESSAGE })
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword: string;
}

class ForgotPasswordDto {
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254)
  email: string;
}

/** The token from an e-mailed link. */
class EmailTokenDto {
  @IsString()
  @Length(20, 100, { message: 'Link inválido.' })
  token: string;
}

class ResetPasswordDto extends EmailTokenDto {
  @IsString()
  @Matches(STRONG_PASSWORD, { message: WEAK_PASSWORD_MESSAGE })
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword: string;
}

type Session = { user: UserView };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly signups: SignupService,
    private readonly emails: EmailAuthService,
  ) {}

  /**
   * Creates an adventurer's account, signs it in and e-mails the confirmation link: until it's
   * opened, only the routes marked @AllowUnconfirmed() answer.
   */
  @Public()
  @Post('signup')
  @HttpCode(201)
  async signup(
    @Body() body: SignupDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    await this.signups.signup(body, request.ip ?? 'unknown');
    const { token, user } = await this.auth.login(body.email, body.password);
    await this.emails.sendConfirmation(user);
    setSessionCookie(response, token);
    return { user: toUserView(user) };
  }

  /** Opens the confirmation link (`/confirmar?token=` in the app). */
  @Public()
  @Post('confirm-email')
  @HttpCode(204)
  async confirmEmail(@Body() body: EmailTokenDto): Promise<void> {
    await this.emails.confirm(body.token);
  }

  @AllowUnconfirmed()
  @Post('resend-confirmation')
  @HttpCode(204)
  async resendConfirmation(@CurrentUser() user: User): Promise<void> {
    await this.emails.resendConfirmation(user);
  }

  /** E-mails a link to choose a new password; the same answer whether the e-mail exists or not. */
  @Public()
  @Post('forgot-password')
  @HttpCode(204)
  async forgotPassword(
    @Body() body: ForgotPasswordDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.emails.forgotPassword(body.email, request.ip ?? 'unknown');
  }

  /** Sets the new password from the e-mailed link and signs in (every other device is signed out). */
  @Public()
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(
    @Body() body: ResetPasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const { token, user } = await this.emails.resetPassword(
      body.token,
      body.newPassword,
    );
    setSessionCookie(response, token);
    return { user: toUserView(user) };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const { token, user } = await this.auth.login(body.email, body.password);
    setSessionCookie(response, token);
    return { user: toUserView(user) };
  }

  // Public so a stale cookie can always be cleared.
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) response: Response): void {
    clearSessionCookie(response);
  }

  @AllowUnconfirmed()
  @Get('me')
  me(@CurrentUser() user: User): Session {
    return { user: toUserView(user) };
  }

  @Put('name')
  async updateName(
    @CurrentUser() user: User,
    @Body() body: NameDto,
  ): Promise<Session> {
    return { user: toUserView(await this.auth.updateName(user.id, body.name)) };
  }

  @Post('onboarded')
  @HttpCode(200)
  async onboarded(@CurrentUser() user: User): Promise<Session> {
    return { user: toUserView(await this.auth.markOnboarded(user.id)) };
  }

  @Put('look')
  async updateLook(
    @CurrentUser() user: User,
    @Body() body: UpdateLookDto,
  ): Promise<Session> {
    return { user: toUserView(await this.auth.updateLook(user.id, body.look)) };
  }

  /**
   * Changes the signed-in user's own password. Signs them out of every other device; this one
   * gets a new session cookie.
   */
  @Put('password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: User,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = await this.auth.changePassword(user.id, body.newPassword);
    setSessionCookie(response, token);
  }
}
