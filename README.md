<p align="center">
  <img src="frontend/src/assets/backpack.png" alt="Bagtale logo" width="96">
</p>

# Bagtale

Your trips told as a 2D RPG adventure.

Bagtale turns a real trip into an interactive story on an animated map. Each stop is a point on the
map and a **slide** (title, text and photos). Going to the next one makes your pixel-art **character
walk** there, and the text appears in an **RPG dialog box**. A small local **AI model** can help write
each slide from your notes. When it's ready, publish the story and share its link, or keep it to
yourself.

The interface is in Brazilian Portuguese and English.

## What it does

- **Map editor:** search for a city, right click to create a slide, drag pins and reorder stops.
- **Story player:** the character walks the trail between stops, with autoplay, original chiptune
  music and two layouts (full map, or map and content side by side).
- **Your character:** body, hats, accessories and colors, all drawn in code.
- **"Gerar com IA":** titles, slide texts and your page's bio, on your own machine (llama.cpp).
- **Publishing:** draft, only people with an account, or public. Community page, traveler pages
  (`/p/<username>`), link previews and a sitemap.

## Getting started

You need Docker with Compose v2.

```bash
cp .env.example .env     # set DATABASE_PASSWORD, JWT_SECRET (openssl rand -base64 48) and VITE_MAPBOX_TOKEN
docker compose up -d --build
```

Open http://localhost:5173 and create your account.

- **Maps:** get a free public token (`pk.*`) at [Mapbox](https://account.mapbox.com/access-tokens/)
  and set it as `VITE_MAPBOX_TOKEN`. Mapbox has its own terms and charges above its free tier.
  Without a token the app runs, but shows no map and can't search for places. The token is built into
  the app: after changing it, run `docker compose up -d --build` again.
- **E-mail:** without `RESEND_API_KEY`, the link that confirms a new account only appears in
  `docker compose logs backend`.
- **AI (optional):** `docker compose --profile ai up -d` runs a small local model. The first start
  downloads about 1 GB.
- **On the internet:** put an HTTPS proxy in front (session cookies need it), set `APP_URL` and
  `VITE_API_URL`, fill in `frontend/src/lib/legal.ts`, review the texts of `/termos` and
  `/privacidade`, and rebuild.

## Limits and moderation

Every account can do everything. The `plans` table holds the limits that keep an installation safe
(200 stories per account, 30 slides per story, 3 photos per slide, 300 address searches a day):
change the `free` row, where every account starts.

There is no admin screen. Reports ("Denunciar") are stored in `story_reports`, and an admin API under
`/internal`, off until you set `ADMIN_API_TOKEN`, edits or deletes a story and deletes an account:

```bash
curl -X DELETE -H "Authorization: Bearer $ADMIN_API_TOKEN" http://localhost:3000/internal/stories/<id>
```

## Repository structure

```text
bagtale/
├── frontend/      # the app: React 19, Vite, TanStack Router/Query, Tailwind 4, Mapbox GL
├── backend/       # the API: NestJS 12, Knex, PostgreSQL, BullMQ on Redis
├── agents/        # the AI assistant's default prompts, examples and settings
├── scripts/       # project scripts in Rust (`yarn dev`, the pixel-art covers)
└── compose.yml    # everything on one machine
```

## Development

Needs Node.js 24 and Rust (cargo).

```bash
docker compose up -d postgres redis
npm install && npm run setup
yarn dev                 # backend :3000, frontend :5173
```

Migrations live in `backend/src/database/migrations/` and run on every backend start.

```bash
cd backend && npm run build && npm run lint && npm test
npm run test:e2e         # needs PostgreSQL and Redis; recreates <DATABASE_NAME>_test
cd frontend && npm run build && npm run lint
cd scripts && cargo fmt --check && cargo clippy -- -D warnings && cargo test
```

`AGENTS.md` describes the code in more detail, for people and AI agents.

## Status

Open source and looking for people to carry it on. Bagtale was a hosted product, bagtale.com.br, and
this is its app without payments, ads and the private backoffice. ALTO no longer develops it actively:
fork it, use it, take it further.

## License

[MIT](LICENSE). Created by [ALTO](https://altostudio.com.br).
