import {
  SetMetadata,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../users/user.js';

export const IS_PUBLIC = 'auth:public';
export const ALLOW_UNCONFIRMED = 'auth:allow-unconfirmed';

/** Opens a route to visitors who aren't signed in; every other route requires a session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Lets a signed-in user whose e-mail isn't confirmed yet through (reading the session, signing
 * out, asking for the link again); every other route answers 403 `email_unconfirmed` to them.
 */
export const AllowUnconfirmed = () => SetMetadata(ALLOW_UNCONFIRMED, true);

/** A request that passed the auth guard. */
export type AuthedRequest = Request & { user: User };

/** The signed-in adventurer. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().user,
);
