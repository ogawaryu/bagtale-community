import type { QueryClient } from '@tanstack/react-query'
import { Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { Toaster } from 'sonner'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      {/* Short messages slide down from the top and leave after 5 s: success green, warning yellow, error red. */}
      {/* One toast at a time: a new one replaces the one showing, and each goes after 6 s. */}
      <Toaster position="top-center" duration={6000} visibleToasts={1} richColors toastOptions={{ className: 'font-sans' }} />
    </>
  ),
})
