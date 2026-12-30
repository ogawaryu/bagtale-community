import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Knex } from 'knex';
import { randomBytes } from 'node:crypto';
import { KNEX } from '../database/knex.js';
import { USER_COLUMNS, type Look, type User } from '../users/user.js';
import { hashPassword, verifyPassword } from './password.js';

type TokenPayload = { sub: string; ver: number };

@Injectable()
export class AuthService {
  // Checked when an email has no account, so response times don't reveal which emails exist.
  private readonly dummyHash = hashPassword(randomBytes(16).toString('hex'));

  constructor(
    @Inject(KNEX) private readonly db: Knex,
    private readonly jwt: JwtService,
  ) {}

  /** Saves the character. */
  async updateLook(userId: string, look: Look): Promise<User> {
    const [user]: User[] = await this.db('users')
      .where({ id: userId })
      .update({ look, color: look.shirt, hair: look.hair })
      .returning([...USER_COLUMNS]);
    if (!user) throw new BadRequestException('Usuário não encontrado.');
    return user;
  }

  async updateName(userId: string, name: string): Promise<User> {
    const [user]: User[] = await this.db('users')
      .where({ id: userId })
      .update({ name: name.trim() })
      .returning([...USER_COLUMNS]);
    if (!user) throw new BadRequestException('Usuário não encontrado.');
    return user;
  }

  /** Marks the "Como usar" tour as seen (the first time only). */
  async markOnboarded(userId: string): Promise<User> {
    const [user]: User[] = await this.db('users')
      .where({ id: userId })
      .update({ onboardedAt: this.db.raw('coalesce("onboardedAt", now())') })
      .returning([...USER_COLUMNS]);
    if (!user) throw new BadRequestException('Usuário não encontrado.');
    return user;
  }

  /**
   * Changes the user's own password. Bumps the token version, so every other device is signed
   * out; returns a fresh token for this one.
   */
  async changePassword(userId: string, next: string): Promise<string> {
    const user: User | undefined = await this.db('users')
      .select(...USER_COLUMNS)
      .where({ id: userId })
      .first();
    if (!user) throw new BadRequestException('Usuário não encontrado.');
    const [updated]: User[] = await this.db('users')
      .where({ id: userId })
      .update({
        passwordHash: await hashPassword(next),
        tokenVersion: user.tokenVersion + 1,
      })
      .returning([...USER_COLUMNS]);
    return this.sign(updated);
  }

  /** Whether `password` is the user's current one (to confirm a sensitive action, like deleting the account). */
  async checkPassword(userId: string, password: string): Promise<boolean> {
    const row: { passwordHash: string } | undefined = await this.db('users')
      .where({ id: userId })
      .first('passwordHash');
    return row ? verifyPassword(password, row.passwordHash) : false;
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ token: string; user: User }> {
    const user: (User & { passwordHash: string }) | undefined = await this.db(
      'users',
    )
      .select(...USER_COLUMNS, 'passwordHash')
      .where({ email: email.trim().toLowerCase() })
      .first();
    // Only adventurers sign in to the app.
    const hash = user?.role === 'adventurer' ? user.passwordHash : null;
    const valid = await verifyPassword(
      password,
      hash ?? (await this.dummyHash),
    );
    if (!user || !hash || !valid)
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    if (user.disabledAt)
      throw new ForbiddenException('Conta desativada. Fale com o suporte.');
    const { passwordHash: _hash, ...signedIn } = user;
    return { token: await this.sign(signedIn), user: signedIn };
  }

  /** Tokens carry no expiry; they stop working when the user's token version moves on. */
  sign(user: User): Promise<string> {
    return this.jwt.signAsync({
      sub: user.id,
      ver: user.tokenVersion,
    } satisfies TokenPayload);
  }

  /** The user a token belongs to, or null if it's forged, revoked or the user can't sign in anymore. */
  async authenticate(token: string): Promise<User | null> {
    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      return null;
    }
    const user: User | undefined = await this.db('users')
      .select(...USER_COLUMNS)
      .where({ id: payload.sub })
      .first();
    if (
      !user ||
      user.role !== 'adventurer' ||
      user.disabledAt ||
      user.tokenVersion !== payload.ver
    )
      return null;
    return user;
  }
}
