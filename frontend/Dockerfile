# syntax=docker/dockerfile:1
# Production image: builds the app (static files) and serves them with Caddy on :80, published by
# compose.yml. On the internet, put your own HTTPS proxy in front. The VITE_* values are read in the browser, so they're baked in at build time.
FROM node:24.22.1-alpine3.24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
ARG VITE_API_URL
ARG VITE_MAPBOX_TOKEN
ARG VITE_SENTRY_DSN
ENV VITE_API_URL=$VITE_API_URL VITE_MAPBOX_TOKEN=$VITE_MAPBOX_TOKEN VITE_SENTRY_DSN=$VITE_SENTRY_DSN
# Source maps go to Sentry (see vite.config.ts). The token comes in as a build secret, so it stays
# out of the image and its history; without it the upload is skipped.
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ENV SENTRY_ORG=$SENTRY_ORG SENTRY_PROJECT=$SENTRY_PROJECT
COPY . .
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN npm run build

FROM caddy:2.11.7-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80
