import { AsyncLocalStorage } from 'node:async_hooks';

/** Bagtale speaks Brazilian Portuguese to Portuguese browsers and English to everyone else. */
export type Locale = 'pt-BR' | 'en';
export const LOCALES: readonly Locale[] = ['pt-BR', 'en'];

/**
 * The locale for an `Accept-Language` header: its first language. Any `pt` is Portuguese, any
 * other language English; no header at all (the admin API, scripts, link-preview robots) keeps
 * Portuguese, as before.
 */
export function localeFrom(header?: string | string[]): Locale {
  const value = Array.isArray(header) ? header[0] : header;
  const first = value?.split(',')[0]?.split(';')[0]?.trim().toLowerCase();
  if (!first || first === '*' || first.startsWith('pt')) return 'pt-BR';
  return 'en';
}

const storage = new AsyncLocalStorage<Locale>();

/** Runs `next` (the rest of the request) with the request's locale. */
export function runWithLocale<T>(locale: Locale, next: () => T): T {
  return storage.run(locale, next);
}

/** The current request's locale; Portuguese outside a request. */
export function currentLocale(): Locale {
  return storage.getStore() ?? 'pt-BR';
}

/** The text in the locale (the current request's by default). */
export function t(pt: string, en: string, locale = currentLocale()): string {
  return locale === 'en' ? en : pt;
}
