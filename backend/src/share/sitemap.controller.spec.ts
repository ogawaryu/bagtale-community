import { describe, expect, it } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { SitemapController } from './sitemap.controller.js';

/** A query builder whose every step returns itself and that resolves to `rows`. */
function fakeDb(rows: unknown[]) {
  const query = Object.assign(Promise.resolve(rows), {}) as Record<
    string,
    unknown
  >;
  for (const step of [
    'join',
    'where',
    'whereNull',
    'orderBy',
    'limit',
    'select',
  ])
    query[step] = () => query;
  return (() => query) as unknown as Knex;
}

const config = {
  get: () => 'https://bagtale.example.com/',
} as unknown as ConfigService;

describe('SitemapController', () => {
  it('lists public stories and, once each, the adventurers who wrote them', async () => {
    const controller = new SitemapController(
      fakeDb([
        {
          slug: 'rota-66',
          updatedAt: new Date('2026-10-20T10:00:00Z'),
          profileSlug: 'ana',
        },
        {
          slug: 'café & pão',
          updatedAt: new Date('2026-10-25T10:00:00Z'),
          profileSlug: 'ana',
        },
        {
          slug: 'sem-perfil',
          updatedAt: new Date('2026-10-01T10:00:00Z'),
          profileSlug: null,
        },
      ]),
      config,
    );
    const xml = await controller.sitemap();

    expect(xml).toContain(
      '<loc>https://bagtale.example.com/h/rota-66</loc><lastmod>2026-10-20T10:00:00.000Z</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://bagtale.example.com/h/caf%C3%A9%20%26%20p%C3%A3o</loc>',
    );
    expect(xml).toContain(
      '<loc>https://bagtale.example.com/h/sem-perfil</loc>',
    );
    // Ana's page: once, dated by her newest story.
    expect(xml.match(/\/p\/ana</g)).toHaveLength(1);
    expect(xml).toContain(
      '<loc>https://bagtale.example.com/p/ana</loc><lastmod>2026-10-25T10:00:00.000Z</lastmod>',
    );
  });

  it('is a valid empty sitemap without public stories', async () => {
    const xml = await new SitemapController(fakeDb([]), config).sitemap();
    expect(xml).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
    );
  });
});
