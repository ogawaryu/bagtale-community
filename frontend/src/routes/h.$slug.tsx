import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronDown, Eye, Flag, LoaderCircle, Play, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import backpack from '@/assets/backpack.png'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { StoryPlayer } from '@/components/player/StoryPlayer'
import { PhotoPile } from '@/components/stories/PhotoPile'
import { ReportDialog } from '@/components/stories/ReportDialog'
import { ShareItems } from '@/components/stories/ShareItems'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ApiError } from '@/lib/api'
import { normalizeLook } from '@/lib/look'
import { staticMapUrl } from '@/lib/static-map'
import { sessionQuery } from '@/lib/session'
import { publicStoryQuery, storyLink, viewsLabel, type PublicStory } from '@/lib/stories'
import { locale, plural, t } from '@/lib/i18n'

/** A published story, for anyone with the link: no session, no app header. */
export const Route = createFileRoute('/h/$slug')({
  component: PublicStoryPage,
})

function PublicStoryPage() {
  const { slug } = Route.useParams()
  const story = useQuery(publicStoryQuery(slug))
  const signedIn = Boolean(useQuery(sessionQuery).data)
  // The interactive map loads only on "Assistir": until then, a picture of it.
  const [watching, setWatching] = useState(false)
  const [reporting, setReporting] = useState(false)
  const title = story.data?.title

  // The tab and search engines (which run the app) see the story; robots of social networks get
  // the API's preview page instead (backend share/, sent there by the frontend's Caddyfile).
  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = `${title} - Bagtale`
    return () => {
      document.title = previous
    }
  }, [title])

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2">
        <img src={backpack} alt="" className="size-8 shrink-0 [image-rendering:pixelated]" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-pixel text-[10px] leading-relaxed sm:text-xs">{story.data?.title ?? "Bagtale"}</h1>
          {story.data && (
            <p className="truncate text-xs text-muted-foreground">
              <Link to="/p/$slug" params={{ slug: story.data.author.profileSlug }} className="hover:text-foreground hover:underline">
                {story.data.author.name}
              </Link>
            </p>
          )}
        </div>
        {story.data && (
          <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" aria-label={t('Denunciar história', 'Report story')} title={t('Denunciar história', 'Report story')} onClick={() => setReporting(true)}>
            <Flag />
          </Button>
        )}
        {/* Visitors are invited to sign up; adventurers already signed in can pass it on. */}
        {signedIn ? (
          story.data && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="shrink-0">
                  <Share2 /> {t('Compartilhar', 'Share')} <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <ShareItems title={story.data.title} link={storyLink(slug)} />
              </DropdownMenuContent>
            </DropdownMenu>
          )
        ) : (
          <Button asChild size="sm" className="shrink-0">
            <Link to="/signup">{t('Criar uma conta', 'Create an account')}</Link>
          </Button>
        )}
      </header>
      <ReportDialog slug={slug} open={reporting} onOpenChange={setReporting} />
      {story.isPending ? (
        <div className="flex flex-1 items-center justify-center">
          <LoaderCircle className="size-8 animate-spin" />
          <span className="sr-only">{t('Carregando história', 'Loading story')}</span>
        </div>
      ) : story.isError && story.error instanceof ApiError && story.error.status === 403 ? (
        // Friends only: anyone signed in opens it; after signing in, back here.
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="font-pixel text-xs leading-relaxed">{t('História só para quem tem conta', 'A story for signed-in people only')}</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {t('Esta aventura é só para quem tem conta no Bagtale. Entre para assistir.', 'This adventure is only for people with a Bagtale account. Sign in to watch it.')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/login" search={{ voltar: `/h/${slug}` }}>
                {t('Entrar para ver', 'Sign in to see it')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/signup">{t('Criar conta grátis', 'Create a free account')}</Link>
            </Button>
          </div>
        </div>
      ) : story.isError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="font-pixel text-xs leading-relaxed">
            {story.error instanceof ApiError && story.error.status === 404 ? t('História não encontrada', 'Story not found') : t('Não foi possível abrir a história', "Couldn't open the story")}
          </p>
          <p className="text-sm text-muted-foreground">{t('O autor pode ter voltado a história para rascunho.', 'The author may have turned the story back into a draft.')}</p>
          <Button asChild variant="outline">
            <Link to="/signup">{t('Criar a minha', 'Create mine')}</Link>
          </Button>
        </div>
      ) : watching ? (
        <StoryPlayer
          className="flex-1"
          slides={story.data.slides}
          music={story.data.music}
          layout={story.data.layout}
          branding={story.data.branding}
          author={{
            name: story.data.author.name,
            look: normalizeLook(story.data.author.look),
          }}
          ending={
            // Every shared link ends inviting whoever watched it to tell their own trip.
            signedIn ? (
              <div className="flex flex-wrap justify-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button>
                      <Share2 /> {t('Compartilhar', 'Share')} <ChevronDown className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="center">
                    <ShareItems title={story.data.title} link={storyLink(slug)} />
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button asChild variant="outline">
                  <Link to="/">{t('Criar minha história', 'Create my story')}</Link>
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-stone-700">{t('Sua viagem também pode virar uma aventura assim. É grátis.', "Your trip can become an adventure like this too. It's free.")}</p>
                <Button asChild size="lg">
                  <Link to="/signup">{t('Criar minha aventura', 'Create my adventure')}</Link>
                </Button>
              </>
            )
          }
        />
      ) : (
        <Preview story={story.data} onWatch={() => setWatching(true)} />
      )}
    </div>
  )
}

const published = new Intl.DateTimeFormat(locale, { dateStyle: 'long' })

/** The story's cover: a picture of its map, the author's character and "Assistir aventura". */
function Preview({ story, onWatch }: { story: PublicStory; onWatch: () => void }) {
  const image = staticMapUrl(story.slides)
  const stopsLabel = plural(story.slides.length, ['parada', 'stop'], ['paradas', 'stops'])
  // Every country the trip goes through, in the order it gets there.
  const countries = story.slides.reduce<Array<{ name: string; code: string | null }>>((list, slide) => {
    if (slide.country && !list.some((item) => item.name === slide.country)) list.push({ name: slide.country, code: slide.countryCode })
    return list
  }, [])

  return (
    <div className="relative flex flex-1 items-end justify-center overflow-hidden bg-surface-muted sm:items-center">
      {image && (
        <img src={image} alt={t(`Mapa da aventura com ${stopsLabel}`, `Map of the adventure with ${stopsLabel}`)} className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-black/50 via-black/10 to-transparent" aria-hidden />
      <div className="relative m-4 flex w-full max-w-md flex-col items-center gap-3">
        {/* The trip's photos, scattered like prints, over the cover card. */}
        <PhotoPile photos={story.slides.flatMap((slide) => slide.photos)} title={story.title} />
        <div className="relative flex w-full flex-col items-center gap-4 rounded-xl border bg-card/95 p-5 text-center shadow-lg">
          <PixelCharacter look={normalizeLook(story.author.look)} scale={3} />
          <div>
            <h2 className="font-pixel text-xs leading-relaxed">{story.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {story.author.name} · {stopsLabel}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-muted-foreground">
              {story.publishedAt && (
                <span>
                  {t('Publicada em', 'Published on')} <time dateTime={story.publishedAt}>{published.format(new Date(story.publishedAt))}</time>
                </span>
              )}
              {story.publishedAt && <span aria-hidden>·</span>}
              <span className="flex items-center gap-1">
                <Eye className="size-3.5" aria-hidden />
                {viewsLabel(story.views)}
              </span>
            </p>
            {countries.length > 0 && (
              <ul className="mt-2 flex flex-wrap justify-center gap-1.5" aria-label={t('Países da aventura', 'Countries of the adventure')}>
                {countries.map((country) => (
                  <li key={country.name} className="flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-xs">
                    {country.code && <span className="font-pixel text-[8px] text-secondary">{country.code}</span>}
                    {country.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={onWatch}
            className="flex items-center justify-center gap-2 border-4 border-foreground bg-piper-gold px-6 py-3 font-pixel text-xs text-piper-petroleum uppercase shadow-[5px_5px_0_0_var(--foreground)] transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-[7px_7px_0_0_var(--foreground)] active:translate-0.5 active:shadow-none"
          >
            <Play className="size-5" aria-hidden /> {t('Assistir aventura', 'Watch adventure')}
          </button>
        </div>
      </div>
    </div>
  )
}
