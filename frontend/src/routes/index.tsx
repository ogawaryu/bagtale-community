import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { BookOpen, Eye, Globe, LockKeyhole, MapPin, Palette, Plus, Settings, Sparkles, Trash2, UserRound } from 'lucide-react'
import { DialogBox } from '@/components/character/DialogBox'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { AppHeader } from '@/components/layout/AppHeader'
import { AppFooter } from '@/components/layout/AppFooter'
import { NewStoryDialog } from '@/components/stories/NewStoryDialog'
import { PhotoPile } from '@/components/stories/PhotoPile'
import { StatusBadge } from '@/components/stories/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { planQuery, useLimitGuard } from '@/lib/plan'
import { requireSession } from '@/lib/session'
import { AiIcon } from '@/components/help/AiIcon'
import { coversFor } from '@/lib/covers'
import { storiesQuery, useDeleteStory, viewsLabel, type SlidePhoto, type StoryListItem } from '@/lib/stories'
import { isEnglish, t } from '@/lib/i18n'

export const Route = createFileRoute('/')({ beforeLoad: requireSession, component: HomePage })

const STEPS = [
  {
    icon: BookOpen,
    title: t('Conte sobre a viagem', 'Tell about the trip'),
    text: t(
      'Clique em "Nova história" e responda três perguntas: o destino, a experiência principal e o que torna o lugar especial. O título sai daí.',
      'Click "New story" and answer three questions: the destination, the main experience and what makes the place special. The title comes from them.',
    ),
  },
  {
    icon: MapPin,
    title: t('Marque os lugares', 'Mark the places'),
    text: t(
      'Clique em "+ Slide" para criar uma parada no centro do mapa, ou use o botão direito no lugar exato. Arraste os pontos e mude a ordem quando quiser.',
      'Click "+ Slide" to create a stop at the center of the map, or right-click the exact spot. Drag the pins and change the order whenever you like.',
    ),
  },
  {
    icon: Sparkles,
    title: t('Conte o que viveu', 'Tell what you lived'),
    text: isEnglish ? (
      <>At each stop, write a short text about what you felt or saw, or click <AiIcon /> and the AI writes it from two questions.</>
    ) : (
      <>Em cada ponto, escreva um texto curto sobre o que sentiu ou viu, ou clique em <AiIcon /> e a IA escreve a partir de duas perguntas.</>
    ),
  },
  {
    icon: Globe,
    title: t('Assista e publique', 'Watch and publish'),
    text: t('Veja seu personagem andar pelo mapa e publique para mandar o link no WhatsApp.', 'Watch your character walk the map and publish it to send the link on WhatsApp.'),
  },
]

/** A story without photos shows three pixel-art covers as its pile of prints. */
const placeholderPhotos = (id: string): SlidePhoto[] =>
  coversFor(id, 3).map((url, index) => ({ id: `cover-${index}`, url, width: 64, height: 64 }))

const errorMessage = (error: unknown) => error instanceof Error ? error.message : t('Não foi possível concluir. Tente novamente.', "Couldn't finish. Try again.")

function HomePage() {
  const { user } = Route.useRouteContext()
  const stories = useQuery(storiesQuery)
  const deleteStory = useDeleteStory()
  const [creating, setCreating] = useState(false)
  const [removing, setRemoving] = useState<StoryListItem | null>(null)
  const plan = useQuery(planQuery)
  const guard = useLimitGuard()

  function startCreating() {
    if (guard('stories', plan.data?.usage.stories ?? 0)) setCreating(true)
  }

  async function remove() {
    if (!removing) return
    try {
      await deleteStory.mutateAsync(removing.id)
      setRemoving(null)
    } catch { /* rendered from mutation state */ }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader user={user} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-pixel text-sm leading-relaxed sm:text-base">{t('Minhas histórias', 'My stories')}</h1>
            {plan.data && <p className="mt-1 text-sm text-muted-foreground">{t(
                  `${plan.data.usage.stories} de ${plan.data.plan.maxStories} histórias`,
                  `${plan.data.usage.stories} of ${plan.data.plan.maxStories} stories`,
                )}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to="/p/$slug" params={{ slug: user.profileSlug }}><UserRound /> {t('Minha página', 'My page')}</Link></Button>
            <Button data-tour="new-story" disabled={plan.data?.overLimit} onClick={startCreating}><Plus /> {t('Nova história', 'New story')}</Button>
          </div>
        </div>

        {plan.data?.overLimit && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            {t(
              `Você tem mais histórias do que o limite de ${plan.data.plan.maxStories} por conta. Até apagar o excesso, as histórias ficam somente leitura.`,
              `You have more stories than the limit of ${plan.data.plan.maxStories} per account. Until you delete the extra ones, your stories are read-only.`,
            )}
          </div>
        )}

        {stories.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={t('Carregando histórias', 'Loading stories')}>
            {[1, 2, 3].map((item) => <div key={item} className="h-52 animate-pulse rounded-xl bg-muted" />)}
          </div>
        ) : stories.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p>{errorMessage(stories.error)}</p>
            <Button className="mt-4" variant="outline" onClick={() => stories.refetch()}>{t('Tentar novamente', 'Try again')}</Button>
          </div>
        ) : stories.data.length === 0 ? (
          <section className="grid gap-6 md:grid-cols-[3fr_7fr]" data-tour="stories">
            <div className="flex flex-col items-center justify-end gap-6 rounded-xl border bg-card p-6">
              <PixelCharacter look={user.look} scale={5} />
              <DialogBox speaker={user.name} className="w-full">
                {t(
                  'Sua próxima aventura começa aqui! Antes de partir, que tal deixar o personagem com a sua cara?',
                  'Your next adventure starts here! Before setting off, how about making the character look like you?',
                )}
              </DialogBox>
              <div className="flex w-full flex-col gap-2">
                <Button asChild variant="outline"><Link to="/personagem"><Palette /> {t('Configurar avatar', 'Set up avatar')}</Link></Button>
                <Button asChild variant="ghost"><Link to="/configuracoes"><Settings /> {t('Configurações', 'Settings')}</Link></Button>
              </div>
            </div>
            <div className="flex flex-col gap-6 rounded-xl border bg-card p-6">
              <div>
                <h2 className="font-pixel text-xs leading-relaxed">{t('Como criar a sua história', 'How to create your story')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('Da viagem real a uma aventura RPG para compartilhar, em quatro passos.', 'From a real trip to an RPG adventure to share, in four steps.')}</p>
              </div>
              <ol className="grid gap-4 sm:grid-cols-2">
                {STEPS.map(({ icon: Icon, title: stepTitle, text }, index) => (
                  <li key={stepTitle} className="flex gap-3 rounded-lg border bg-muted/30 p-4">
                    <span className="flex size-9 shrink-0 items-center justify-center border-2 border-foreground bg-piper-gold font-pixel text-[10px] text-piper-petroleum shadow-[2px_2px_0_0_var(--foreground)]">{index + 1}</span>
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1.5 font-medium"><Icon className="size-4 shrink-0 text-secondary" aria-hidden />{stepTitle}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                disabled={plan.data?.overLimit}
                onClick={startCreating}
                className="group mt-auto flex items-center justify-center gap-2 self-start border-4 border-foreground bg-piper-gold px-6 py-4 font-pixel text-xs text-piper-petroleum uppercase shadow-[5px_5px_0_0_var(--foreground)] transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-[7px_7px_0_0_var(--foreground)] active:translate-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-50 max-sm:w-full motion-safe:animate-[cta-bob_2.4s_ease-in-out_infinite] hover:animate-none"
              >
                <Plus className="size-5" aria-hidden /> {t('Começar uma nova história', 'Start a new story')}
              </button>
            </div>
          </section>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-tour="stories">
            {stories.data.map((story) => (
              <Card key={story.id} className="min-w-0">
                <div className="px-6">
                  {story.coverPhotos.length > 0 ? (
                    <PhotoPile photos={story.coverPhotos} title={story.title} compact />
                  ) : (
                    // No photos yet: pixel-art scenes stand in, the same ones for this story.
                    <PhotoPile photos={placeholderPhotos(story.id)} title={story.title} compact pixelated />
                  )}
                </div>
                <CardHeader>
                  <div className="mb-2 flex flex-wrap gap-2">
                    <StatusBadge visibility={story.visibility} />
                    {story.locked && <Badge variant="destructive"><LockKeyhole /> {t('Somente leitura', 'Read-only')}</Badge>}
                  </div>
                  <CardTitle className="line-clamp-2 font-pixel text-xs leading-relaxed">{story.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-2"><BookOpen className="size-4" />{story.slideCount}{plan.data && `/${plan.data.plan.maxSlides}`} {story.slideCount === 1 ? 'slide' : 'slides'}</span>
                  {story.visibility !== 'private' && <span className="flex items-center gap-2"><Eye className="size-4" />{viewsLabel(story.views)}</span>}
                </CardContent>
                <CardFooter className="mt-auto flex gap-2">
                  <Button asChild className="flex-1"><Link to="/historias/$id" params={{ id: story.id }}>{story.locked ? t('Ver história', 'See story') : t('Editar', 'Edit')}</Link></Button>
                  <Button variant="outline" size="icon" aria-label={`${t('Excluir', 'Delete')} ${story.title}`} onClick={() => setRemoving(story)}><Trash2 /></Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </main>
      <AppFooter />

      <NewStoryDialog open={creating} onOpenChange={setCreating} />

      <Dialog open={Boolean(removing)} onOpenChange={(open) => { if (!open) setRemoving(null); deleteStory.reset() }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('Excluir história?', 'Delete story?')}</DialogTitle><DialogDescription>“{removing?.title}” {t('e todos os seus slides serão apagados. Esta ação não pode ser desfeita.', "and all its slides will be deleted. This can't be undone.")}</DialogDescription></DialogHeader>
          {deleteStory.isError && <p className="text-sm text-destructive">{errorMessage(deleteStory.error)}</p>}
          <DialogFooter><Button variant="outline" onClick={() => setRemoving(null)}>{t('Cancelar', 'Cancel')}</Button><Button variant="destructive" disabled={deleteStory.isPending} onClick={() => void remove()}>{deleteStory.isPending ? t('Excluindo…', 'Deleting…') : t('Excluir', 'Delete')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
