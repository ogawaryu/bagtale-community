import { currentLocale, t } from '../i18n/locale.js';
/**
 * The page link previews read for a shared story (/h/<slug>): WhatsApp, Telegram, Facebook and the
 * rest don't run the app's JavaScript, so the frontend's Caddyfile sends their robots here instead
 * (caddy/sites/bagtale.caddy). Only Open Graph tags matter; a person who lands here anyway
 * is sent on to the app.
 */

/** The stop's points for the map picture. */
export interface Point {
  lng: number;
  lat: number;
}

export interface SharePage {
  title: string;
  description: string;
  /** The story's address in the app (og:url, and where people are sent). */
  url: string;
  /** The 1200×630 picture, or null when there's nothing to draw. */
  image: string | null;
  /** What the picture shows, for screen readers in the apps that show it. */
  imageAlt?: string;
  /** A public story: who wrote it and when, as an Open Graph article. */
  article?: { author: string; publishedAt: Date | null; updatedAt: Date };
}

export const IMAGE_WIDTH = 1200;
export const IMAGE_HEIGHT = 630;

const STYLE = 'mapbox/outdoors-v12';
const TRAIL = 'F2A900';
const PIN = '517278';

function escape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Cuts at a word, with an ellipsis, so a preview's description stays short. */
export function excerpt(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, '')}…`;
}

export function renderSharePage(page: SharePage): string {
  const title = escape(page.title);
  const description = escape(page.description);
  const url = escape(page.url);
  const image = page.image
    ? `
    <meta property="og:image" content="${escape(page.image)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="${IMAGE_WIDTH}" />
    <meta property="og:image:height" content="${IMAGE_HEIGHT}" />
    <meta name="twitter:image" content="${escape(page.image)}" />${
      page.imageAlt
        ? `
    <meta property="og:image:alt" content="${escape(page.imageAlt)}" />
    <meta name="twitter:image:alt" content="${escape(page.imageAlt)}" />`
        : ''
    }`
    : '';
  const article = page.article
    ? `
    <meta property="article:author" content="${escape(page.article.author)}" />${
      page.article.publishedAt
        ? `
    <meta property="article:published_time" content="${page.article.publishedAt.toISOString()}" />`
        : ''
    }
    <meta property="article:modified_time" content="${page.article.updatedAt.toISOString()}" />
    <meta property="article:section" content="${t('Viagens', 'Travel')}" />`
    : '';
  return `<!doctype html>
<html lang="${currentLocale()}">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:type" content="article" />
    <meta property="og:locale" content="${t('pt_BR', 'en_US')}" />
    <meta property="og:site_name" content="Bagtale" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />${image}${article}
    <meta name="twitter:card" content="${page.image ? 'summary_large_image' : 'summary'}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta http-equiv="refresh" content="0; url=${url}" />
  </head>
  <body>
    <p><a href="${url}">${title}</a></p>
  </body>
</html>
`;
}

/** Google's polyline encoding (precision 5), which the Static Images API takes for paths. */
export function encodePolyline(points: Point[]): string {
  let output = '';
  let lastLat = 0;
  let lastLng = 0;
  const encode = (value: number) => {
    let rest = value < 0 ? ~(value << 1) : value << 1;
    let chunk = '';
    while (rest >= 0x20) {
      chunk += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
      rest >>= 5;
    }
    return chunk + String.fromCharCode(rest + 63);
  };
  for (const point of points) {
    const lat = Math.round(point.lat * 1e5);
    const lng = Math.round(point.lng * 1e5);
    output += encode(lat - lastLat) + encode(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  }
  return output;
}

/**
 * The story's map at the preview's size (Mapbox Static Images, the same picture the public page
 * shows, from `frontend/src/lib/static-map.ts`): the trail and the numbered stops.
 */
export function shareMapUrl(points: Point[], token: string): string | null {
  if (points.length === 0) return null;
  const pins = points
    .slice(0, 99)
    .map(
      (point, index) =>
        `pin-l-${index + 1}+${PIN}(${point.lng.toFixed(5)},${point.lat.toFixed(5)})`,
    );
  const path =
    points.length > 1
      ? [`path-6+${TRAIL}-0.9(${encodeURIComponent(encodePolyline(points))})`]
      : [];
  const overlay = [...path, ...pins].join(',');
  const view =
    points.length > 1
      ? 'auto'
      : `${points[0].lng.toFixed(5)},${points[0].lat.toFixed(5)},13`;
  const params = new URLSearchParams({
    access_token: token,
    ...(points.length > 1 ? { padding: '80' } : {}),
  });
  return `https://api.mapbox.com/styles/v1/${STYLE}/static/${overlay}/${view}/${IMAGE_WIDTH}x${IMAGE_HEIGHT}?${params}`;
}
