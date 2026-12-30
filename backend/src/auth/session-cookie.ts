import type { Request, Response } from 'express';

export const SESSION_COOKIE = 'bagtale_session';

// Tokens don't expire, but browsers cap cookie lifetime at about 400 days.
const MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;

/**
 * httpOnly keeps the token away from page scripts; Secure keeps it off plain http (browsers treat
 * localhost as secure, so local dev still works); SameSite=Lax keeps it off cross-site requests.
 */
const OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
} as const;

export function setSessionCookie(response: Response, token: string) {
  response.cookie(SESSION_COOKIE, token, { ...OPTIONS, maxAge: MAX_AGE_MS });
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(SESSION_COOKIE, OPTIONS);
}

export function readSessionCookie(request: Request): string | null {
  for (const pair of (request.headers.cookie ?? '').split(';')) {
    const [name, ...value] = pair.trim().split('=');
    if (name === SESSION_COOKIE) return decodeURIComponent(value.join('='));
  }
  return null;
}
