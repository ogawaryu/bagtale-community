import * as Sentry from '@sentry/react'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'mapbox-gl/dist/mapbox-gl.css'
import './index.css'
import { ApiError } from './lib/api'
import { EMAIL_UNCONFIRMED, sessionQuery } from './lib/session'
import { routeTree } from './routeTree.gen'

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  enabled: import.meta.env.PROD && Boolean(import.meta.env.VITE_SENTRY_DSN),
})

/**
 * A 401 anywhere means the session was revoked (new password elsewhere): back to login. A 403
 * `email_unconfirmed` means the e-mail still needs confirming.
 */
function handleUnauthorized(error: Error) {
  if (!(error instanceof ApiError)) return
  if (error.status === 403 && error.code === EMAIL_UNCONFIRMED) {
    void router.navigate({ to: '/confirmar-email' })
    return
  }
  if (error.status !== 401) return
  queryClient.setQueryData(sessionQuery.queryKey, null)
  void router.navigate({ to: '/login' })
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleUnauthorized }),
  mutationCache: new MutationCache({ onError: handleUnauthorized }),
})
const router = createRouter({ routeTree, context: { queryClient } })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// The splash in index.html stays until the first page is ready (session checked, its code loaded),
// so the app opens on it instead of a blank screen.
void router
  .load()
  .catch(console.error)
  .finally(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </StrictMode>,
    ),
  )
