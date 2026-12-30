/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /** Error reports to your own Sentry project; off when empty. */
  readonly VITE_SENTRY_DSN?: string
  /** Mapbox public token (pk.*) for the story maps. */
  readonly VITE_MAPBOX_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
