import { randomBytes } from 'node:crypto';

/** "Uma semana em Salvador" → "uma-semana-em-salvador-3fa91c": readable, and unique enough. */
export function slugify(text: string, fallback: string): string {
  const root =
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 100) || fallback;
  return `${root}-${randomBytes(3).toString('hex')}`;
}
