import { useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MapboxMap } from 'mapbox-gl'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ArrowLeft, CircleHelp, GalleryHorizontal, LoaderCircle, LockKeyhole, MousePointerClick, Plus, Save, Sparkles, Trash2 } from 'lucide-react'
import { AppHeader } from '@/components/layout/AppHeader'
import { MapView } from '@/components/map/MapView'
import { PlaceSearch } from '@/components/map/PlaceSearch'
import { LayoutMenu } from '@/components/stories/LayoutMenu'
import { MusicMenu } from '@/components/stories/MusicMenu'
import { PublishMenu } from '@/components/stories/PublishMenu'
import { SlideList } from '@/components/stories/SlideList'
import { SlidePhotos } from '@/components/stories/SlidePhotos'
import { StatusBadge } from '@/components/stories/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { draftSlide, useSuggestionFeedback, type JobStatus, type SlideDraftInput, type Suggestion } from '@/lib/assistant'
import { placeName, searchPlaces, type Place } from '@/lib/geocode'
import { handlePlanLimit, planQuery, useLimitGuard } from '@/lib/plan'
import { requireSession } from '@/lib/session'
import {
  SLIDE_ANSWER_MAX,
  SLIDE_PLACE_MAX,
  SLIDE_TEXT_MAX,
  SLIDE_TITLE_MAX,
  STORY_TITLE_MAX,
  storyQuery,
  useCreateSlide,
  useDeleteSlide,
  useOrderSlides,
  useUpdateSlide,
  useUpdateStory,
  type Slide,
  type SlideAnswers,
  type SlideInput,
  type StoryTrip,
} from '@/lib/stories'
import { isEnglish, t } from '@/lib/i18n'

export const Route = createFileRoute('/historias/$id')({ beforeLoad: requireSession, component: StoryEditor })

type Point = { lng: number; lat: number }
type ContextMenu = Point & { x: number; y: number }

const BRAZIL: [number, number] = [-51.9, -14.2]
/** How long after the last keystroke the story's title saves itself. */
const TITLE_SAVE_MS = 1000
const message = (error: unknown) => error instanceof Error ? error.message : t('Não foi possível concluir. Tente novamente.', "Couldn't finish. Try again.")

function inputFrom(slide: Slide): SlideInput {
  return { title: slide.title, place: slide.place ?? '', lng: slide.lng, lat: slide.lat, text: slide.text, answers: { ...slide.answers } }
}

/**
 * The story editor: a large map (drag to move, search a city or neighborhood, right click or long
 * press to create a slide there) and the slide list on the right, whose order top to bottom is the
 * order the published story plays. A slide opens in a dialog to be written.
 */
function StoryEditor() {
  const { user } = Route.useRouteContext()
  const { id } = Route.useParams()
  const story = useQuery(storyQuery(id))
  const updateStory = useUpdateStory(id)
  const createSlide = useCreateSlide(id)
  const updateSlide = useUpdateSlide(id)
  const orderSlides = useOrderSlides(id)
  const deleteSlide = useDeleteSlide(id)
  const [removing, setRemoving] = useState<Slide | null>(null)
  const maxSlides = useQuery(planQuery).data?.plan.maxSlides
  const guard = useLimitGuard()
  const mapRef = useRef<MapboxMap | null>(null)
  const [selectedId, setSelectedId] = useState<string>()
  const [editingId, setEditingId] = useState<string>()
  const [menu, setMenu] = useState<ContextMenu | null>(null)
  const [storyTitle, setStoryTitle] = useState<string>()
  const savingTitle = useRef<string | null>(null)

  const slides = story.data?.slides
  const locked = story.data?.locked ?? false
  const editing = slides?.find((slide) => slide.id === editingId)
  const mutationError = updateStory.error ?? createSlide.error ?? updateSlide.error ?? orderSlides.error
  const title = storyTitle ?? story.data?.title ?? ''

  const points = useMemo(() => slides?.map(({ id: slideId, lng, lat }) => ({ id: slideId, lng, lat })) ?? [], [slides])
  // Where the map opens: the first slide, or all of Brazil for a new story.
  const [initial] = useState(() => ({ center: BRAZIL, zoom: 3 }))
  const center: [number, number] = points[0] ? [points[0].lng, points[0].lat] : initial.center

  function onMapReady(map: MapboxMap) {
    mapRef.current = map
    // With slides, the map opens framing all of them: once it has loaded and knows its size.
    if (points.length > 0) {
      const frame = () => {
        map.resize()
        if (points.length === 1) map.jumpTo({ center: [points[0].lng, points[0].lat], zoom: 15 })
        else {
          const lngs = points.map((point) => point.lng)
          const lats = points.map((point) => point.lat)
          map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 90, bottom: 60, left: 60, right: 60 }, maxZoom: 16, duration: 0 })
        }
      }
      if (map.loaded()) frame()
      else map.once('load', frame)
    }
    // A story without slides opens on the destination told when it was started.
    const destination = story.data?.trip?.destination.trim()
    if (points.length === 0 && destination) {
      void searchPlaces(destination, crypto.randomUUID(), null)
        // Close enough to see the city's streets, ready to mark the first stop.
        .then(([place]) => { if (place && mapRef.current === map) map.flyTo({ center: place.center, zoom: 14 }) })
        .catch(() => undefined)
    }
  }

  /** The map's center once it's zoomed in on a city; the search then looks for spots around it. */
  function nearCity() {
    const map = mapRef.current
    if (!map || map.getZoom() < 9) return null
    const { lng, lat } = map.getCenter()
    return { lng, lat }
  }

  function goToPlace(place: Place) {
    const map = mapRef.current
    if (!map) return
    if (place.bbox) map.fitBounds([[place.bbox[0], place.bbox[1]], [place.bbox[2], place.bbox[3]]], { padding: 40, maxZoom: 14 })
    else map.flyTo({ center: place.center, zoom: 14 })
  }

  function focusSlide(slide: Slide) {
    setSelectedId(slide.id)
    const map = mapRef.current
    map?.flyTo({ center: [slide.lng, slide.lat], zoom: Math.max(map.getZoom(), 11) })
  }

  async function addSlideAt({ lng, lat }: Point) {
    // Only the coordinates: the context menu's point also carries where on screen it opened.
    const point = { lng, lat }
    setMenu(null)
    if (locked || createSlide.isPending) return
    const position = (slides?.length ?? 0) + 1
    if (!guard('slides', position - 1)) return
    const place = (await placeName(point))?.slice(0, SLIDE_PLACE_MAX) ?? ''
    try {
      const result = await createSlide.mutateAsync({
        title: place ? place.slice(0, SLIDE_TITLE_MAX) : `${t('Parada', 'Stop')} ${position}`,
        place,
        ...point,
        // Written in the dialog that opens next, by hand or with "Gerar com IA".
        text: '',
        answers: { experience: '', special: '' },
      })
      const created = result.slides.at(-1)
      setSelectedId(created?.id)
      setEditingId(created?.id)
    } catch (error) {
      handlePlanLimit(error)
    }
  }

  function addSlideAtCenter() {
    const map = mapRef.current
    const at = map?.getCenter() ?? { lng: center[0], lat: center[1] }
    void addSlideAt({ lng: at.lng, lat: at.lat })
  }

  async function movePoint(slideId: string, point: Point) {
    const slide = slides?.find((item) => item.id === slideId)
    if (locked || !slide) return
    try { await updateSlide.mutateAsync({ id: slideId, body: { ...inputFrom(slide), ...point } }) } catch { /* rendered below */ }
  }

  async function removeSlide() {
    if (!removing) return
    try {
      await deleteSlide.mutateAsync(removing.id)
      if (selectedId === removing.id) setSelectedId(undefined)
      setRemoving(null)
      toast.success(t('Slide removido.', 'Slide removed.'))
    } catch { /* rendered in the dialog */ }
  }

  /** Saves the title being typed, if it's a real change; a blank one goes back on leaving the field. */
  async function rename({ leaving = false } = {}) {
    if (storyTitle === undefined || locked || !story.data) return
    const typed = storyTitle
    if (!typed.trim()) {
      if (leaving) setStoryTitle(undefined)
      return
    }
    if (typed.trim() === story.data.title) return void setStoryTitle(undefined)
    // Leaving the field right after the pause would send the same title twice.
    if (savingTitle.current === typed.trim()) return
    savingTitle.current = typed.trim()
    try {
      await updateStory.mutateAsync(typed.trim())
      // Typing may have gone on while saving: keep what's newer.
      setStoryTitle((current) => (current === typed ? undefined : current))
    } catch { /* rendered below */ } finally {
      savingTitle.current = null
    }
  }

  // The title saves itself a moment after typing stops (and when leaving the field).
  useEffect(() => {
    if (storyTitle === undefined) return
    const timer = setTimeout(() => void rename(), TITLE_SAVE_MS)
    return () => clearTimeout(timer)
    // rename reads the latest state; only the typed title restarts the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyTitle])

  useEffect(() => {
    if (!menu) return
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setMenu(null)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menu])

  if (story.isPending) return <div className="flex min-h-dvh items-center justify-center"><LoaderCircle className="size-8 animate-spin" /><span className="sr-only">{t('Carregando história', 'Loading story')}</span></div>

  if (story.isError) return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-xl px-4 py-16 text-center">
        <h1 className="font-pixel text-sm">{t('Não foi possível abrir a história', "Couldn't open the story")}</h1>
        <p className="mt-4 text-muted-foreground">{message(story.error)}</p>
        <div className="mt-6 flex justify-center gap-2"><Button asChild variant="outline"><Link to="/">{t('Voltar', 'Back')}</Link></Button><Button onClick={() => story.refetch()}>{t('Tentar novamente', 'Try again')}</Button></div>
      </main>
    </div>
  )

  const list = story.data.slides

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:h-dvh">
      <AppHeader user={user} />
      <main className="flex min-h-0 w-full flex-1 flex-col gap-3 px-3 py-3 md:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop has "Histórias" in the header; phones get a back button here. */}
          <Button asChild variant="ghost" size="icon" className="md:hidden"><Link to="/" aria-label={t('Voltar para histórias', 'Back to stories')}><ArrowLeft /></Link></Button>
          <Input aria-label={t('Título da história', 'Story title')} className="min-w-0 flex-1 font-pixel text-xs max-md:basis-[calc(100%-3rem)] md:w-md md:flex-none" value={title} maxLength={STORY_TITLE_MAX} disabled={locked} onChange={(event) => setStoryTitle(event.target.value)} onBlur={() => void rename({ leaving: true })} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          {/* Phones read it on the Publicar button, which shows it too. */}
          <StatusBadge visibility={story.data.visibility} className="max-md:hidden" />
          {locked && <Badge variant="destructive"><LockKeyhole /> {t('Somente leitura', 'Read-only')}</Badge>}
          {updateStory.isPending && <span className="flex items-center gap-1 text-xs text-muted-foreground" role="status"><LoaderCircle className="size-3.5 animate-spin" /> {t('Salvando…', 'Saving…')}</span>}
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <MusicMenu story={story.data} disabled={locked} />
            <LayoutMenu story={story.data} disabled={locked} />
            <PublishMenu story={story.data} />
          </div>
        </div>

        {locked && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{t('Você tem mais histórias do que o limite por conta. Você ainda pode vê-la ou excluí-la na lista, mas não pode editar.', "You have more stories than the limit per account. You can still see it or delete it from the list, but you can't edit it.")}</div>}
        {mutationError && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{message(mutationError)}</div>}

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section data-tour="map" className="relative h-[60vh] min-h-80 overflow-hidden rounded-xl border lg:h-auto" onContextMenu={(event) => event.preventDefault()}>
            <MapView
              className="h-full"
              center={center}
              zoom={points.length ? 11 : initial.zoom}
              points={points}
              selectedId={selectedId}
              interactive={!locked}
              onReady={onMapReady}
              onMapClick={() => setMenu(null)}
              onMoveStart={() => setMenu(null)}
              onContextMenu={(point, pixel) => { if (!locked) setMenu({ ...point, ...pixel }) }}
              onPointMove={(slideId, point) => void movePoint(slideId, point)}
              onPointSelect={(slideId) => { setSelectedId(slideId); setEditingId(slideId) }}
            />
            <PlaceSearch className="absolute top-3 left-3 w-[min(22rem,calc(100%-4.5rem))]" onSelect={goToPlace} near={nearCity} />
            {/* Beside the zoom buttons; under the search on phones, where the top is narrow. */}
            {!locked && !createSlide.isPending && (
              <p className="pointer-events-none absolute top-16 left-3 flex max-w-[calc(100%-4.5rem)] items-center gap-1.5 rounded-md bg-card/90 px-2 py-1.5 text-xs text-muted-foreground shadow sm:top-2.5 sm:right-12 sm:left-auto sm:max-w-56">
                <MousePointerClick className="size-3.5 shrink-0" aria-hidden />
                {isEnglish ? (
                  <span><span className="max-md:hidden">Right-click</span><span className="md:hidden">Tap and hold</span> on the map to create a slide at the exact spot</span>
                ) : (
                  <span><span className="max-md:hidden">Botão direito</span><span className="md:hidden">Toque e segure</span> no mapa para criar um slide no lugar exato</span>
                )}
              </p>
            )}
            {menu && (
              <div role="menu" className="absolute z-10 min-w-44 rounded-md border bg-card p-1 shadow-lg" style={{ left: Math.max(4, menu.x), top: Math.max(4, menu.y) }}>
                <button type="button" role="menuitem" autoFocus disabled={createSlide.isPending} onClick={() => void addSlideAt(menu)} className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted focus:bg-muted focus:outline-none">
                  <Plus className="size-4" /> {t('Criar slide aqui', 'Create slide here')}
                </button>
              </div>
            )}
            {createSlide.isPending && (
              <div className="absolute top-16 left-3 flex items-center gap-2 rounded-md bg-card px-3 py-2 text-sm shadow sm:top-2.5 sm:right-12 sm:left-auto" role="status"><LoaderCircle className="size-4 animate-spin" /> {t('Criando slide…', 'Creating slide…')}</div>
            )}
          </section>

          <aside data-tour="slides" className="flex min-h-0 flex-col rounded-xl border bg-card">
            <div className="flex items-center justify-between gap-2 border-b p-3">
              <h2 className="flex items-baseline gap-2">
                <span className="font-pixel text-[11px]">Slides</span>
                <span className="text-xs text-muted-foreground tabular-nums">{list.length}{maxSlides !== undefined && ` ${t('de', 'of')} ${maxSlides}`}</span>
              </h2>
              <div className="flex items-center gap-1">
                {!locked && list.length > 1 && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button type="button" aria-label={t('Como mudar a ordem', 'How to change the order')} className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                          <CircleHelp className="size-4" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">{t('Arraste os slides para mudar a ordem', 'Drag the slides to change the order')}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {!locked && <Button size="sm" variant="outline" disabled={createSlide.isPending} onClick={addSlideAtCenter}><Plus /> Slide</Button>}
              </div>
            </div>
            <div className="overflow-y-auto p-2 lg:flex-1">
              {list.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">
                  {isEnglish ? (
                    <>Search for the city on the map and click <strong>+ Slide</strong> to create the first stop at its center. For the exact spot, right-click (or tap and hold).</>
                  ) : (
                    <>Busque a cidade no mapa e clique em <strong>+ Slide</strong> para criar a primeira parada no centro dele. Para o lugar exato, use o botão direito (ou toque e segure).</>
                  )}
                </p>
              ) : (
                <SlideList
                  slides={list}
                  selectedId={selectedId}
                  locked={locked}
                  onOpen={(slide) => { focusSlide(slide); setEditingId(slide.id) }}
                  onRemove={(slide) => { deleteSlide.reset(); setRemoving(slide) }}
                  onReorder={(ids) => orderSlides.mutateAsync(ids).catch(() => undefined)}
                />
              )}
            </div>
          </aside>
        </div>
      </main>

      {editing && (
        <SlideDialog
          key={editing.id}
          storyId={id}
          slide={editing}
          index={list.findIndex((slide) => slide.id === editing.id)}
          previous={list[list.findIndex((slide) => slide.id === editing.id) - 1]?.text}
          trip={story.data.trip ?? undefined}
          locked={locked}
          onClose={() => setEditingId(undefined)}
        />
      )}
      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Remover slide?', 'Remove slide?')}</DialogTitle>
            <DialogDescription>“{removing?.title}” {t('e o texto dele serão apagados. Esta ação não pode ser desfeita.', "and its text will be deleted. This can't be undone.")}</DialogDescription>
          </DialogHeader>
          {deleteSlide.isError && <p role="alert" className="text-sm text-destructive">{message(deleteSlide.error)}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>{t('Cancelar', 'Cancel')}</Button>
            <Button variant="destructive" disabled={deleteSlide.isPending} onClick={() => void removeSlide()}><Trash2 />{deleteSlide.isPending ? t('Removendo…', 'Removing…') : t('Remover', 'Remove')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/**
 * Writes one slide: just the short text the character says in the dialog box at this point. The
 * sparkles above it ("Gerar com IA") ask two questions and let the assistant write it.
 */
function SlideDialog({ storyId, slide, index, previous, trip, locked, onClose }: {
  storyId: string
  slide: Slide
  index: number
  previous?: string
  trip?: StoryTrip
  locked: boolean
  onClose: () => void
}) {
  const updateSlide = useUpdateSlide(storyId)
  const [form, setForm] = useState<SlideInput>(() => inputFrom(slide))
  const feedback = useSuggestionFeedback<string>()

  async function save() {
    try {
      // Keeps the point where it is now: it may have been dragged while the dialog was open.
      // A blank title falls back to the place (or the stop's number): the API needs one.
      const title = form.title.trim() || slide.place || `${t('Parada', 'Stop')} ${index + 1}`
      await updateSlide.mutateAsync({ id: slide.id, body: { ...form, title, lng: slide.lng, lat: slide.lat } })
      feedback.settle(form.text)
      toast.success(t('Slide salvo.', 'Slide saved.'))
      onClose()
    } catch { /* rendered below */ }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="sr-only">Slide {index + 1}</DialogTitle>
          {/* The title starts as the place's name, a suggestion the adventurer can change. */}
          <div className="flex items-center gap-2 pr-8">
            <GalleryHorizontal className="size-5 shrink-0 text-secondary" aria-hidden />
            <Input
              aria-label={t('Título do slide', 'Slide title')}
              className="h-9 min-w-0 flex-1 border-transparent px-2 text-base font-semibold shadow-none hover:border-input focus-visible:border-input"
              value={form.title}
              maxLength={SLIDE_TITLE_MAX}
              disabled={locked}
              placeholder={slide.place || `${t('Parada', 'Stop')} ${index + 1}`}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </div>
          <DialogDescription>{locked
              ? t('Somente leitura: a história excede o seu plano.', 'Read-only: the story exceeds your plan.')
              : t('O que seu personagem vai contar nesse ponto: um texto curto sobre o que você sentiu ou viu.', 'What your character will tell at this stop: a short text about what you felt or saw.')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="slide-text">{t('Texto', 'Text')}</Label>
            {!locked && (
              <SlideAssistant
                initial={form.answers}
                request={{ title: form.title, place: form.place, previous, trip }}
                onDraft={({ value, jobId }, answers) => {
                  const text = value.slice(0, SLIDE_TEXT_MAX)
                  feedback.track({ value: text, jobId })
                  setForm((current) => ({ ...current, text, answers }))
                }}
              />
            )}
          </div>
          <Textarea id="slide-text" className="min-h-32" value={form.text} maxLength={SLIDE_TEXT_MAX} disabled={locked} placeholder={t('Ex.: Subi até o mirante no fim da tarde e a cidade inteira acendeu lá embaixo.', 'E.g.: I climbed to the viewpoint in the late afternoon and the whole city lit up below.')} onChange={(event) => setForm({ ...form, text: event.target.value })} />
          <p className="text-right text-xs text-muted-foreground">{form.text.length}/{SLIDE_TEXT_MAX}</p>
        </div>
        <SlidePhotos storyId={storyId} slideId={slide.id} photos={slide.photos} locked={locked} />
        {updateSlide.error && <p role="alert" className="text-sm text-destructive">{message(updateSlide.error)}</p>}
        {!locked && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>{t('Cancelar', 'Cancel')}</Button>
            <Button disabled={updateSlide.isPending} onClick={() => void save()}><Save />{updateSlide.isPending ? t('Salvando…', 'Saving…') : t('Salvar', 'Save')}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

const SLIDE_QUESTIONS: { key: keyof SlideAnswers; label: string; placeholder: string }[] = [
  {
    key: 'experience',
    label: t('Nesse ponto, qual foi a sua experiência?', 'What did you experience at this stop?'),
    placeholder: t('Ex.: subi até o mirante no fim da tarde', 'E.g.: I climbed to the viewpoint in the late afternoon'),
  },
  {
    key: 'special',
    label: t('O que torna esse ponto especial?', 'What makes this stop special?'),
    placeholder: t('Ex.: a cidade inteira acendendo lá embaixo', 'E.g.: the whole city lighting up below'),
  },
]

/** "Gerar com IA" above the slide's text: an icon that opens two questions about this point. */
function SlideAssistant({ initial, request, onDraft }: {
  initial: SlideAnswers
  request: Omit<SlideDraftInput, 'answers'>
  onDraft: (suggestion: Suggestion<string>, answers: SlideAnswers) => void
}) {
  const [open, setOpen] = useState(false)
  const [answers, setAnswers] = useState(initial)
  const [status, setStatus] = useState<JobStatus>()
  const [drafting, setDrafting] = useState(false)
  const [error, setError] = useState('')
  const hasAnswer = Object.values(answers).some((answer) => answer.trim())

  async function generate() {
    if (!hasAnswer || drafting) return
    setError('')
    setStatus(undefined)
    setDrafting(true)
    try {
      onDraft(await draftSlide({ ...request, answers }, setStatus), answers)
      setOpen(false)
    } catch (failure) {
      // The month's "Gerar com IA" are gone: the upgrade modal says so.
      if (handlePlanLimit(failure)) setOpen(false)
      else setError(message(failure))
    } finally {
      setDrafting(false)
    }
  }

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="outline" size="icon-sm" aria-label={t('Gerar com IA', 'Write with AI')} onClick={() => setOpen(true)}>
              <Sparkles />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">{t('Gerar com IA', 'Write with AI')}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <Dialog open={open} onOpenChange={(value) => !drafting && setOpen(value)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void generate() }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" aria-hidden /> {t('Gerar com IA', 'Write with AI')}</DialogTitle>
              <DialogDescription>{t('Responda pelo menos uma pergunta; a IA escreve o texto desse ponto.', "Answer at least one question; the AI writes this stop's text.")}</DialogDescription>
            </DialogHeader>
            {SLIDE_QUESTIONS.map(({ key, label, placeholder }, position) => (
              <div key={key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor={`slide-${key}`}>{label}</Label>
                  <span className="shrink-0 text-xs text-muted-foreground">{answers[key].length}/{SLIDE_ANSWER_MAX}</span>
                </div>
                <Textarea id={`slide-${key}`} className="min-h-16" autoFocus={position === 0} value={answers[key]} maxLength={SLIDE_ANSWER_MAX} placeholder={placeholder} disabled={drafting} onChange={(event) => setAnswers({ ...answers, [key]: event.target.value })} />
              </div>
            ))}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={drafting} onClick={() => setOpen(false)}>{t('Cancelar', 'Cancel')}</Button>
              <Button type="submit" disabled={!hasAnswer || drafting}>
                {drafting ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                {drafting ? draftLabel(status) : t('Gerar texto', 'Write text')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function draftLabel(status?: JobStatus) {
  if (!status) return t('Enviando…', 'Sending…')
  if (status.status === 'queued')
    return status.position > 0 ? t(`Na fila: posição ${status.position}`, `In line: position ${status.position}`) : t('Na fila…', 'In line…')
  if (status.status === 'running') return t('Escrevendo…', 'Writing…')
  return t('Finalizando…', 'Finishing…')
}
