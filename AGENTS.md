# AGENTS.md

Guide for AI agents (and humans) working on **Bagtale**. `README.md` says what it is and how to run
it; this file says where things live and the rules to follow.

## Where things live

### Backend (`backend/src`, NestJS, ESM)

- `auth/`, `users/`, `mail/`: cookie session (JWT, `bagtale_session`; bumping `tokenVersion` signs
  the user out everywhere), sign-up with e-mail confirmation, password reset. Routes need a session by
  default; `@Public()` opts out and `@AllowUnconfirmed()` lets an unconfirmed account in. Responses go
  through `toUserView`: never return `passwordHash`. Without `RESEND_API_KEY`, e-mails are only logged.
- `stories/`: stories, slides, publishing (`private`, `friends`, `public`), views, reports and the
  community. Authors never see the moderation columns (`STORY_COLUMNS`).
- `storage/`: slide photos, always 640×480 WebP without metadata, in a folder or an S3 bucket.
- `plans/`: the limits per account (`plans` table, 402 `{ message, limit }` past them).
- `geo/`: address search through Mapbox, counted per day in Redis.
- `assistant/`: "Gerar com IA" through a queue (BullMQ) to an OpenAI-compatible server (`LLM_URL`).
  The prompts in use are the latest version in `assistant_versions`, seeded from `agents/`.
- `share/`: link previews for robots and the sitemap; `frontend/Caddyfile` sends them there.
- `profiles/`: usernames and traveler pages. `accounts/`: deleting an account and its files.
- `i18n/`: the code throws Portuguese; `messages.ts` translates it for English requests. A new message
  needs an entry there.
- `/internal/*`: the admin API, off unless `ADMIN_API_TOKEN` is set (`Authorization: Bearer`).

### Frontend (`frontend/src`, React)

- `routes/`: one file per page (TanStack Router; `routeTree.gen.ts` is generated).
- `lib/api.ts` is the only way to call the backend; the other `lib/` files hold queries and mutations.
- `lib/i18n.ts`: every text people read is `t('português', 'English')`.
- `components/player/`: the story player. `components/character/draw.ts`: the pixel-art character.
- `components/map/`: Mapbox map and place search. `components/ui/`: shadcn/Radix.

## Mirrored values

Change both sides together: password rules (`backend/src/auth/password.ts`, `frontend/src/lib/password.ts`),
terms version (`backend/src/auth/terms.ts`, `frontend/src/lib/legal.ts`), character options
(`backend/src/users/user.ts`, `backend/src/auth/look.dto.ts`, `frontend/src/lib/look.ts`), usernames
(`backend/src/profiles/username.ts`, `frontend/src/lib/profile.ts`), report reasons and layouts
(`backend/src/stories/story.ts`, `frontend/src/lib/stories.ts`).

## Rules

- Code, comments and docs in English; interface texts in Portuguese and English.
- Every screen works on phones (~375px) and desktop, without horizontal scroll.
- Schema changes are new migrations, registered in `migrations/index.ts`. Never edit a published one.
- Project scripts are written in Rust, in `scripts/src/bin/`.
- npm per app (`package-lock.json`); `yarn dev` at the root.
- Never commit `.env`; document new variables in `.env.example`.
- Don't run `npm run build` in `backend/` while `yarn dev` runs: it empties `dist/` under the watch.

## Checks

```bash
cd backend && npm run build && npm run lint && npm test && npm run test:e2e
cd frontend && npm run build && npm run lint
cd scripts && cargo fmt --check && cargo clippy -- -D warnings && cargo test
```
