import { createFileRoute, redirect } from '@tanstack/react-router'

/** The old address of an adventurer's page: it moved to `/p/<username>`. */
export const Route = createFileRoute('/viajante/$slug')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/p/$slug', params: { slug: params.slug }, replace: true })
  },
})
