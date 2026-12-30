import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { createHash, randomBytes } from 'node:crypto';
import { KNEX } from '../database/knex.js';
import { MailService } from '../mail/mail.service.js';
import { confirmEmailMail, resetPasswordMail } from '../mail/templates.js';
import { USER_COLUMNS, type User } from '../users/user.js';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

type TokenKind = 'confirm' | 'reset';

const TOKEN_TTL_MS: Record<TokenKind, number> = {
  confirm: 48 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
};
/** Links an account can ask for in a day (São Paulo time). */
export const MAX_RESETS_PER_DAY = 2;
export const MAX_CONFIRMATIONS_PER_DAY = 3;
/** Forgot-password requests per address in the window, whatever the e-mail. */
const MAX_FORGOT_PER_ADDRESS = 10;
const ADDRESS_WINDOW_MS = 60 * 60 * 1000;

export const DISABLED_MESSAGE = 'Conta desativada. Fale com o suporte.';
export const INVALID_LINK_MESSAGE =
  'Link inválido ou expirado. Peça um novo para continuar.';

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/**
 * The links sent by e-mail: confirming the address after signup and choosing a new password.
 * Tokens are random, stored hashed, valid once; the daily limits count the links issued today.
 */
@Injectable()
export class EmailAuthService {
  private readonly logger = new Logger(EmailAuthService.name);
  private readonly appUrl: string;
  // In memory, like the signup limit: one backend process; it resets on restart.
  private readonly forgotByAddress = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly auth: AuthService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.appUrl = (
      config.get<string>('APP_URL') ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');
  }

  /** Sends the confirmation link; a failure is logged, the user can ask again. */
  async sendConfirmation(user: User): Promise<void> {
    try {
      const token = await this.issue(user.id, 'confirm');
      await this.mail.send(
        confirmEmailMail({
          to: user.email,
          name: user.name,
          appUrl: this.appUrl,
          url: `${this.appUrl}/confirmar?token=${token}`,
        }),
      );
    } catch (error) {
      this.logger.error(
        `Confirmation e-mail to user ${user.id} failed: ${String(error)}`,
      );
    }
  }

  /** "Reenviar": only while unconfirmed, a few times a day. */
  async resendConfirmation(user: User): Promise<void> {
    if (user.emailVerifiedAt) return;
    if (
      (await this.countToday(user.id, 'confirm')) >= MAX_CONFIRMATIONS_PER_DAY
    )
      throw new HttpException(
        'Você já pediu muitos e-mails de confirmação hoje. Tente amanhã.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const token = await this.issue(user.id, 'confirm');
    await this.mail.send(
      confirmEmailMail({
        to: user.email,
        name: user.name,
        appUrl: this.appUrl,
        url: `${this.appUrl}/confirmar?token=${token}`,
      }),
    );
  }

  async confirm(token: string): Promise<void> {
    const userId = await this.consume(token, 'confirm');
    await this.db('users')
      .where({ id: userId })
      .update({
        emailVerifiedAt: this.db.raw('coalesce("emailVerifiedAt", now())'),
      });
  }

  /**
   * Sends a reset link if the e-mail has an account that can sign in. Unknown e-mails answer the
   * same as known ones; past the daily limit the account gets a 429.
   */
  async forgotPassword(email: string, address: string): Promise<void> {
    this.limitAddress(address);
    const user: User | undefined = await this.db('users')
      .select(...USER_COLUMNS)
      .where({ email: email.trim().toLowerCase(), role: 'adventurer' })
      .first();
    if (!user || user.disabledAt) return;
    if ((await this.countToday(user.id, 'reset')) >= MAX_RESETS_PER_DAY)
      throw new HttpException(
        `Você já pediu ${MAX_RESETS_PER_DAY} links para trocar a senha hoje. Tente de novo amanhã.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const token = await this.issue(user.id, 'reset');
    // Not awaited: answering before Resend does keeps the timing close to an unknown e-mail's.
    void this.mail
      .send(
        resetPasswordMail({
          to: user.email,
          name: user.name,
          appUrl: this.appUrl,
          url: `${this.appUrl}/nova-senha?token=${token}`,
        }),
      )
      .catch((error: unknown) =>
        this.logger.error(
          `Reset e-mail to user ${user.id} failed: ${String(error)}`,
        ),
      );
  }

  /**
   * Sets the new password, signs every device out and this one in. Opening the link proves the
   * e-mail is theirs, so it also confirms it.
   */
  async resetPassword(
    token: string,
    password: string,
  ): Promise<{ token: string; user: User }> {
    const userId = await this.consume(token, 'reset');
    const current: Pick<User, 'disabledAt'> | undefined = await this.db('users')
      .where({ id: userId })
      .first('disabledAt');
    if (!current) throw new BadRequestException(INVALID_LINK_MESSAGE);
    if (current.disabledAt) throw new ForbiddenException(DISABLED_MESSAGE);
    const [user]: User[] = await this.db('users')
      .where({ id: userId })
      .update({
        passwordHash: await hashPassword(password),
        tokenVersion: this.db.raw('"tokenVersion" + 1'),
        emailVerifiedAt: this.db.raw('coalesce("emailVerifiedAt", now())'),
      })
      .returning([...USER_COLUMNS]);
    return { token: await this.auth.sign(user), user };
  }

  private async issue(userId: string, kind: TokenKind): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.db('email_tokens').insert({
      id: hashToken(token),
      userId,
      kind,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS[kind]),
    });
    return token;
  }

  /** Marks the token used and returns its user; 400 if it's unknown, used or expired. */
  private async consume(token: string, kind: TokenKind): Promise<string> {
    const [row]: { userId: string }[] = await this.db('email_tokens')
      .where({ id: hashToken(token), kind })
      .whereNull('usedAt')
      .where('expiresAt', '>', this.db.fn.now())
      .update({ usedAt: this.db.fn.now() })
      .returning(['userId']);
    if (!row) throw new BadRequestException(INVALID_LINK_MESSAGE);
    return row.userId;
  }

  private async countToday(userId: string, kind: TokenKind): Promise<number> {
    const row = await this.db('email_tokens')
      .where({ userId, kind })
      .whereRaw(
        `"createdAt" >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`,
      )
      .count<{ count: string }>({ count: '*' })
      .first();
    return Number(row?.count ?? 0);
  }

  private limitAddress(address: string, now = Date.now()) {
    const entry = this.forgotByAddress.get(address);
    const current =
      entry && entry.resetAt > now
        ? entry
        : { count: 0, resetAt: now + ADDRESS_WINDOW_MS };
    if (current.count >= MAX_FORGOT_PER_ADDRESS)
      throw new HttpException(
        'Muitos pedidos daqui. Tente de novo mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    current.count += 1;
    this.forgotByAddress.set(address, current);
  }
}
