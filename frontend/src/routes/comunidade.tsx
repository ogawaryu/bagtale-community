import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { DialogBox } from '@/components/character/DialogBox'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { AppHeader } from '@/components/layout/AppHeader'
import { AppFooter } from '@/components/layout/AppFooter'
import { PublicStoryCard } from '@/components/stories/PublicStoryCard'
import { Button } from '@/components/ui/button'
import { requireSession } from '@/lib/session'
import { communityQuery } from '@/lib/stories'
import { t } from '@/lib/i18n'

/** Everyone's public stories (not the friends-only ones), newest first. */
export const Route = createFileRoute('/comunidade')({ beforeLoad: requireSession, component: CommunityPage })

function CommunityPage() {
  const { user } = Route.useRouteContext()
  const stories = useQuery(communityQuery)

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader user={user} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:px-8">
        <div>
          <h1 className="font-pixel text-sm leading-relaxed sm:text-base">{t('Comunidade', 'Community')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('Aventuras que outros viajantes publicaram para todos.', 'Adventures other travelers published for everyone.')}</p>
        </div>

        {stories.isPending ? (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('Carregando histórias', 'Loading stories')}>
            {[1, 2, 3].map((item) => <div key={item} className="h-96 animate-pulse bg-muted" />)}
          </div>
        ) : stories.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p>{stories.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => stories.refetch()}>{t('Tentar novamente', 'Try again')}</Button>
          </div>
        ) : stories.data.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-6 py-10">
            <PixelCharacter look={user.look} scale={4} />
            <DialogBox speaker={user.name} className="w-full">
              {t('Ninguém publicou uma aventura para todos ainda. Que tal ser o primeiro?', 'Nobody has published an adventure for everyone yet. How about being the first?')}
            </DialogBox>
            <Button asChild><Link to="/">{t('Minhas histórias', 'My stories')}</Link></Button>
          </div>
        ) : (
          <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {stories.data.map((story) => (
              <PublicStoryCard key={story.slug} story={story} />
            ))}
          </ul>
        )}
      </main>
      <AppFooter />
    </div>
  )
}
