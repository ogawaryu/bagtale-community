import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { StoryPlayer } from '@/components/player/StoryPlayer'
import { Button } from '@/components/ui/button'
import { planQuery } from '@/lib/plan'
import { requireSession } from '@/lib/session'
import { storyQuery } from '@/lib/stories'
import { t } from '@/lib/i18n'

/** The author's preview of their story in the player, published or not. */
export const Route = createFileRoute('/historias/$id_/assistir')({ beforeLoad: requireSession, component: WatchPage })

function WatchPage() {
  const { user } = Route.useRouteContext()
  const { id } = Route.useParams()
  const story = useQuery(storyQuery(id))
  const plan = useQuery(planQuery).data?.plan

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex items-center gap-2 border-b bg-card px-3 py-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/historias/$id" params={{ id }} aria-label={t('Voltar para o editor', 'Back to the editor')}><ArrowLeft /></Link>
        </Button>
        <h1 className="min-w-0 truncate font-pixel text-[10px] leading-relaxed sm:text-xs">{story.data?.title ?? t('Carregando…', 'Loading…')}</h1>
      </header>
      {story.isPending ? (
        <div className="flex flex-1 items-center justify-center"><LoaderCircle className="size-8 animate-spin" /><span className="sr-only">{t('Carregando história', 'Loading story')}</span></div>
      ) : story.isError ? (
        <p className="p-6 text-center text-muted-foreground">{story.error.message}</p>
      ) : (
        <StoryPlayer className="flex-1" slides={story.data.slides} music={story.data.music} layout={story.data.layout} branding={plan?.branding ?? false} author={{ name: user.name, look: user.look }}
          ending={
            <Button asChild>
              <Link to="/historias/$id" params={{ id }}>{t('Voltar ao editor', 'Back to the editor')}</Link>
            </Button>
          }
        />
      )}
    </div>
  )
}
