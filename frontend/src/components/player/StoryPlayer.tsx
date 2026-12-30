import mapboxgl from 'mapbox-gl'
import backpack from '@/assets/backpack.png'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Flag, ImageIcon, MapPin, Music, Pause, Play, RotateCcw, VolumeX } from 'lucide-react'
import { DialogBox } from '@/components/character/DialogBox'
import { PhotoViewer } from '@/components/player/PhotoViewer'
import { PlaceBanner } from '@/components/player/PlaceBanner'
import { StopCard } from '@/components/player/StopCard'
import type { SlideLocation } from '@/lib/location'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import type { Step } from '@/components/character/draw'
import type { Look } from '@/lib/look'
import type { SlidePhoto, StoryLayout } from '@/lib/stories'
import { AdventureTheme, type MusicTheme } from '@/lib/chiptune'
import { REPO_URL } from '@/lib/project'
import { cn } from '@/lib/utils'
import { plural, t } from '@/lib/i18n'

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
const TYPE_MS = 25
/** One beat of the walk cycle: left foot, stand, right foot, stand. */
const STEP_MS = 140
/** Autoplay waits this long after the text is out, counting down in the dialog box. */
const AUTOPLAY_SECONDS = 6
const PRESS_MS = 250
/** Anterior / Próximo: solid white, green on hover or when its arrow key is pressed. */
const NAV_BUTTON =
  'inline-flex h-8 items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 text-sm font-medium text-stone-900 shadow-sm transition-colors hover:border-emerald-600 hover:bg-emerald-600 hover:text-white data-pressed:border-emerald-600 data-pressed:bg-emerald-600 data-pressed:text-white focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50'
const WALK_CYCLE: Step[] = [1, 0, 2, 0]
const PLAYER_ZOOM = 15
const ZOOM_RANGE = 2
/** Roughly the dialog box and buttons' height, kept clear when centering the character. */
const DIALOG_SPACE = 220

export type PlayerSlide = SlideLocation & { title: string; place: string | null; lng: number; lat: number; text: string; photos?: SlidePhoto[] }
type Point = { lng: number; lat: number }

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** How long the walk between two points takes: longer trips walk longer, within 1–3.5 s. */
function walkDuration(from: Point, to: Point) {
  const distance = Math.hypot(to.lng - from.lng, to.lat - from.lat)
  return Math.min(3500, Math.max(1000, distance * 4000))
}

/**
 * Plays a story: the adventurer walks along the trail from slide to slide on the map, then the
 * slide's text is typed in an RPG dialog box. Arrow keys or the buttons move between slides; with
 * reduced motion the character jumps and the text appears at once. After the last slide ("Fim", or
 * autoplay's countdown) comes the end screen, with "Assistir de novo" and the page's `ending`.
 */
export function StoryPlayer({ slides, author, music: musicTheme = 'classic', layout = 'explore', branding = false, ending, className }: {
  slides: PlayerSlide[]
  author: { name: string; look: Look }
  /** The story's theme (picked in the editor). */
  music?: MusicTheme
  /**
   * `explore`: the map fills it, the text in a floating dialog box. `split`: the map and character
   * on the left (on top on phones), the slide's title, text and photos and every stop on the right.
   */
  layout?: StoryLayout
  /** "Feito com Bagtale" in a corner (`plans.branding`). */
  branding?: boolean
  /** What the end screen offers under "Fim da aventura": signing up, sharing, back to the editor. */
  ending?: ReactNode
  className?: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const characterRef = useRef<mapboxgl.Marker | null>(null)
  const positionRef = useRef<Point | null>(null)
  const [characterElement] = useState(() => document.createElement('div'))
  const [index, setIndex] = useState(0)
  const [walking, setWalking] = useState(false)
  const [step, setStep] = useState<Step>(0)
  const [facingLeft, setFacingLeft] = useState(false)
  const [typed, setTyped] = useState(0)
  // Each viewer's choice, remembered in their browser (storage may be unavailable).
  // Stories always start playing by themselves; the button switches to manual.
  const [auto, setAuto] = useState(true)
  const [countdown, setCountdown] = useState(AUTOPLAY_SECONDS)
  const [pressed, setPressed] = useState<'prev' | 'next' | null>(null)
  // Past the last slide: the end screen covers the player.
  const [ended, setEnded] = useState(false)
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const slide = slides[index]
  const last = index === slides.length - 1

  const go = useCallback(
    (to: number) => {
      setIndex(Math.max(0, Math.min(slides.length - 1, to)))
      setTyped(0)
      setCountdown(AUTOPLAY_SECONDS)
      setEnded(false)
    },
    [slides.length],
  )
  /** "Próximo", the right arrow and autoplay: the next slide, or the end screen after the last. */
  const next = useCallback(() => (index === slides.length - 1 ? setEnded(true) : go(index + 1)), [go, index, slides.length])

  // The map, the trail, a numbered pin per slide and the character's marker.
  useEffect(() => {
    if (!TOKEN || !container.current || slides.length === 0) return
    const first = slides[0]
    const map = new mapboxgl.Map({
      accessToken: TOKEN,
      container: container.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: [first.lng, first.lat],
      // Close in, streets in view: the character walks this street map from stop to stop.
      zoom: PLAYER_ZOOM,
      // Viewers can look around a little, not lose the character: two levels each way.
      minZoom: PLAYER_ZOOM - ZOOM_RANGE,
      maxZoom: PLAYER_ZOOM + ZOOM_RANGE,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => {
      map.addSource('story-trail', {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: slides.map(({ lng, lat }) => [lng, lat]) } },
      })
      map.addLayer({ id: 'story-trail', type: 'line', source: 'story-trail', paint: { 'line-color': '#F2A900', 'line-width': 4, 'line-dasharray': [1.5, 1.5] } })
    })
    const pins = slides.map((item, position) => {
      const element = document.createElement('div')
      element.className = 'flex size-6 items-center justify-center rounded-full border-2 border-white bg-secondary font-pixel text-[8px] text-white shadow'
      element.textContent = String(position + 1)
      return new mapboxgl.Marker({ element }).setLngLat([item.lng, item.lat]).addTo(map)
    })
    characterRef.current = new mapboxgl.Marker({ element: characterElement, anchor: 'bottom' }).setLngLat([first.lng, first.lat]).addTo(map)
    return () => {
      pins.forEach((pin) => pin.remove())
      characterRef.current?.remove()
      characterRef.current = null
      mapRef.current = null
      map.remove()
    }
  }, [characterElement, slides])

  // The map follows its box: switching layout (or anything else resizing it) without a window resize
  // would leave the old size. In explore the dialog box covers the bottom, so the character stays
  // centered above it; in split nothing covers the map.
  useEffect(() => {
    const element = container.current
    const map = mapRef.current
    if (!element || !map) return
    map.setPadding({ top: 0, right: 0, left: 0, bottom: layout === 'split' ? 0 : DIALOG_SPACE })
    const observer = new ResizeObserver(() => {
      map.resize()
      const at = positionRef.current
      if (at) map.jumpTo({ center: [at.lng, at.lat] })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [layout, slides])

  // Walks from where the character stands to the current slide, then types its text.
  useEffect(() => {
    if (!slide) return
    const to = { lng: slide.lng, lat: slide.lat }
    const from = positionRef.current
    const place = (point: Point) => {
      positionRef.current = point
      characterRef.current?.setLngLat([point.lng, point.lat])
    }
    if (!from || reducedMotion() || (from.lng === to.lng && from.lat === to.lat)) {
      place(to)
      mapRef.current?.easeTo({ center: [to.lng, to.lat], duration: from && !reducedMotion() ? 600 : 0 })
      return
    }
    const duration = walkDuration(from, to)
    const start = performance.now()
    let frame = 0
    let first = true
    const tick = (now: number) => {
      if (first) {
        first = false
        setFacingLeft(to.lng < from.lng)
        setWalking(true)
      }
      const t = Math.min(1, Math.max(0, now - start) / duration)
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      const point = { lng: from.lng + (to.lng - from.lng) * eased, lat: from.lat + (to.lat - from.lat) * eased }
      place(point)
      mapRef.current?.setCenter([point.lng, point.lat])
      if (t < 1) {
        setStep(WALK_CYCLE[Math.floor(Math.max(0, now - start) / STEP_MS) % WALK_CYCLE.length])
        frame = requestAnimationFrame(tick)
      } else {
        setStep(0)
        setWalking(false)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      setStep(0)
      setWalking(false)
    }
  }, [slide])

  // The typewriter, once the character has arrived.
  useEffect(() => {
    if (!slide || walking || reducedMotion()) return
    const timer = setInterval(() => {
      setTyped((count) => {
        if (count >= slide.text.length) clearInterval(timer)
        return Math.min(slide.text.length, count + 1)
      })
    }, TYPE_MS)
    return () => clearInterval(timer)
  }, [slide, walking])

  function toggleAuto() {
    setAuto(!auto)
    setCountdown(AUTOPLAY_SECONDS)
  }

  // The adventure theme (lib/chiptune.ts): off until asked, browsers only play sound after a click.
  const theme = useRef<AdventureTheme | null>(null)
  const [music, setMusic] = useState(false)
  function toggleMusic() {
    if (music) {
      theme.current?.stop()
      theme.current = null
    } else {
      theme.current = new AdventureTheme(musicTheme)
      void theme.current.start()
    }
    setMusic(!music)
  }
  useEffect(() => () => theme.current?.stop(), [])

  // Looking at the photos pauses autoplay; closing them resumes it only if it was on.
  const [viewing, setViewing] = useState<{ start: number; resume: boolean } | null>(null)
  function openPhotos(start: number) {
    setViewing({ start, resume: auto })
    setAuto(false)
  }
  function closePhotos() {
    if (viewing?.resume) {
      setAuto(true)
      setCountdown(AUTOPLAY_SECONDS)
    }
    setViewing(null)
  }

  // Autoplay: once the character has arrived and the text is out, give it time to be read, then
  // walk on. After the last slide, the end screen.
  const textDone = !walking && slide !== undefined && (reducedMotion() || typed >= slide.text.length)
  const counting = auto && textDone && !ended
  // One second at a time; at zero, on to the next slide, where the countdown starts over.
  useEffect(() => {
    if (!counting) return
    const timer = setTimeout(() => (countdown <= 1 ? next() : setCountdown(countdown - 1)), 1000)
    return () => clearTimeout(timer)
  }, [counting, countdown, next])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      const direction = event.key === 'ArrowRight' ? 'next' : event.key === 'ArrowLeft' ? 'prev' : null
      if (!direction) return
      if (direction === 'next') next()
      else go(index - 1)
      // The arrow lights its button up, as if it had been pressed.
      setPressed(direction)
      clearTimeout(pressTimer.current)
      pressTimer.current = setTimeout(() => setPressed(null), PRESS_MS)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, next])

  if (!slide) return <div className={cn('flex items-center justify-center p-6 text-center text-muted-foreground', className)}>{t('Esta história ainda não tem slides.', "This story doesn't have slides yet.")}</div>

  const photos = slide.photos ?? []
  const character = (
    <div className="relative flex flex-col items-center">
      {/* Once arrived, a speech balloon over the head shows the stop's photos. */}
      {!walking && photos.length > 0 && (
        <div className="absolute bottom-full mb-2 flex gap-1 border-2 border-stone-900 bg-piper-ivory p-1 shadow-[2px_2px_0_0_#1c1917] after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-x-[6px] after:border-t-[7px] after:border-x-transparent after:border-t-stone-900">
          {photos.map((photo, position) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`${t('Ver foto', 'See photo')} ${position + 1} ${t('de', 'of')} ${photos.length}`}
              onClick={() => openPhotos(position)}
              className="size-10 shrink-0 overflow-hidden border border-stone-900 hover:outline-2 hover:outline-piper-gold"
            >
              <img src={photo.url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className={cn('pointer-events-none drop-shadow-[0_2px_0_rgba(0,0,0,0.35)]', facingLeft && '-scale-x-100')}>
        {/* Each lifted foot bobs the body up one drawing pixel; standing still, it rests. */}
        <PixelCharacter look={author.look} step={step} scale={3} className={cn(walking && step !== 0 && '-translate-y-[3px]')} />
      </div>
    </div>
  )

  const split = layout === 'split'
  // Music and autoplay: beside the slide controls, or in the split panel's header.
  const toggles = (inPanel: boolean) => (
          <TooltipProvider>
            {musicTheme !== 'none' && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn(NAV_BUTTON, 'px-2', inPanel ? '' : 'absolute right-10', music && 'border-emerald-600 bg-emerald-600 text-white')}
                  aria-pressed={music}
                  aria-label={music ? t('Desligar a música', 'Turn the music off') : t('Ligar a música', 'Turn the music on')}
                  onClick={toggleMusic}
                >
                  {music ? <Music className="size-4" /> : <VolumeX className="size-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side={inPanel ? 'bottom' : 'top'}>{music ? t('Música ligada. Clique para desligar.', 'Music on. Click to turn it off.') : t('Ligar a música de aventura.', 'Turn on the adventure music.')}</TooltipContent>
            </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn(NAV_BUTTON, 'px-2', inPanel ? '' : 'absolute right-0', auto && 'border-emerald-600 bg-emerald-600 text-white')}
                  aria-pressed={auto}
                  aria-label={auto ? t('Automático ligado: pausar', 'Autoplay on: pause') : t('Automático desligado: avançar sozinho', 'Autoplay off: advance by itself')}
                  onClick={toggleAuto}
                >
                  {auto ? <Pause className="size-4" /> : <Play className="size-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side={inPanel ? 'bottom' : 'top'}>{auto
                ? t('Automático: avança sozinho. Clique para pausar.', 'Autoplay: advances by itself. Click to pause.')
                : t('Manual: clique para a história avançar sozinha.', 'Manual: click for the story to advance by itself.')}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
  )
  const shownText = walking ? '…' : !slide.text.trim() ? <span className="opacity-60">{t('Este ponto ainda não tem texto.', "This stop doesn't have text yet.")}</span> : reducedMotion() ? slide.text : slide.text.slice(0, typed)
  const countdownLabel = counting && (
    <span className="font-pixel text-[10px] text-piper-gold tabular-nums" aria-label={`${last ? t('Fim da história', 'End of the story') : t('Próximo slide', 'Next slide')} ${t('em', 'in')} ${Math.max(0, countdown)} ${t('segundos', 'seconds')}`}>
      {Math.max(0, countdown)} {t('seg', 's')}
    </span>
  )

  return (
    <div className={cn('relative flex min-h-0 overflow-hidden bg-surface-muted', split ? 'flex-col lg:flex-row' : 'flex-col', className)}>
    <div className={cn('relative flex min-h-0 flex-col', split ? 'h-[45dvh] shrink-0 lg:h-auto lg:flex-1' : 'flex-1')}>
      {TOKEN ? (
        <>
          {/* Mapbox gives its container `position: relative`, so the absolute layer wraps it. */}
          <div className="absolute inset-0">
            <div ref={container} className="h-full w-full" />
          </div>
          {createPortal(character, characterElement)}
        </>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-48">{character}</div>
      )}

      {/* Where this stop is, over the top of the map: at the left on phones, centered on large screens. */}
      <PlaceBanner
        location={slide}
        className="absolute top-2.5 left-2.5 z-10 max-w-[calc(100%-11rem)] lg:left-1/2 lg:max-w-[calc(100%-38rem)] lg:-translate-x-1/2"
      />
      {branding && (
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener"
          className="absolute top-14 left-2.5 z-10 flex items-center gap-1.5 border-2 border-stone-900 bg-piper-ivory px-2 py-1 font-pixel text-[8px] text-stone-900 shadow-[2px_2px_0_0_#1c1917] hover:bg-piper-gold lg:top-2.5"
        >
          <img src={backpack} alt="" className="size-4 [image-rendering:pixelated]" />
          {t('Feito com Bagtale', 'Made with Bagtale')}
        </a>
      )}
      {/* The stop's photos taking turns, or the country's minimap: a corner clear of the character
          (centered) and of the controls (bottom), beside the zoom buttons. */}
      <StopCard
        key={index}
        // In split the photos are in the panel: the corner shows the country instead.
        photos={split ? [] : photos}
        point={slide}
        country={slide.country}
        paused={walking || viewing !== null}
        onOpen={openPhotos}
        className="absolute top-2.5 right-12 z-10 size-24 lg:aspect-[4/3] lg:h-auto lg:w-56"
      />

      <div className="relative mt-auto flex flex-col gap-3 p-3 sm:p-6">
        {/* Controls together, centered above the dialog box; "Automático" at its right edge. */}
        <div className="relative mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-2 max-sm:justify-start">
          <button type="button" className={NAV_BUTTON} data-pressed={pressed === 'prev' || undefined} disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft className="size-4" /> {t('Anterior', 'Previous')}
          </button>
          <span className="rounded-md border bg-white px-2 py-1.5 font-pixel text-[10px] text-stone-900 tabular-nums shadow-sm">
            {index + 1} / {slides.length}
          </span>
          <button type="button" className={NAV_BUTTON} data-pressed={pressed === 'next' || undefined} onClick={next}>
            {last ? <>{t('Fim', 'End')} <Flag className="size-4" /></> : <>{t('Próximo', 'Next')} <ChevronRight className="size-4" /></>}
          </button>
          {!split && toggles(false)}
        </div>
        {!split && <DialogBox speaker={author.name} className="mx-auto w-full max-w-3xl">
          <button type="button" className="block w-full cursor-pointer text-left" aria-label={t('Mostrar o texto todo', 'Show the whole text')} onClick={() => setTyped(slide.text.length)}>
            <span className="block font-pixel text-[10px] leading-relaxed text-piper-gold">{slide.title}</span>
            {slide.place && (
              <span className="mt-1 flex items-center gap-1 text-base text-piper-ivory/80">
                <MapPin className="size-4" aria-hidden /> {slide.place}
              </span>
            )}
            <span className="mt-2 block min-h-18 whitespace-pre-line" aria-live="polite">
              {shownText}
            </span>
          </button>
          {countdownLabel && <span className="absolute right-2 bottom-1.5">{countdownLabel}</span>}
        </DialogBox>}
      </div>
    </div>
      {split && (
        <SplitPanel
          slides={slides}
          index={index}
          author={author.name}
          text={shownText}
          countdown={countdownLabel}
          toggles={toggles(true)}
          onGo={go}
          onPhoto={openPhotos}
          onShowText={() => setTyped(slide.text.length)}
        />
      )}
      {viewing && <PhotoViewer photos={photos} start={viewing.start} title={slide.place || slide.title} onClose={closePhotos} />}
      {ended && <EndScreen author={author} stops={slides.length} ending={ending} onReplay={() => go(0)} onBack={() => setEnded(false)} />}
    </div>
  )
}

/**
 * After the last slide: the adventurer, "Fim da aventura" and how many stops the trip had, then
 * "Assistir de novo" and what the page offers (`ending`). "Voltar à última parada" closes it.
 */
function EndScreen({ author, stops, ending, onReplay, onBack }: {
  author: { name: string; look: Look }
  stops: number
  ending?: ReactNode
  onReplay: () => void
  onBack: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-stone-950/60 p-4 animate-in fade-in motion-reduce:animate-none">
      <section
        aria-labelledby="end-title"
        className="flex w-full max-w-md flex-col items-center gap-4 border-4 border-stone-900 bg-piper-ivory px-5 py-6 text-center text-stone-900 shadow-[6px_6px_0_0_#1c1917] animate-in zoom-in-95 motion-reduce:animate-none"
      >
        <PixelCharacter look={author.look} scale={4} />
        <div className="flex flex-col gap-2">
          <h2 id="end-title" ref={heading} tabIndex={-1} className="font-pixel text-base leading-relaxed outline-none">{t('Fim da aventura', 'The end of the adventure')}</h2>
          <p className="text-sm text-stone-600">
            {t(
              `${author.name} percorreu ${plural(stops, ['parada', 'stop'], ['paradas', 'stops'])}. Obrigado por acompanhar a viagem!`,
              `${author.name} went through ${plural(stops, ['parada', 'stop'], ['paradas', 'stops'])}. Thanks for following the trip!`,
            )}
          </p>
        </div>
        {ending && <div className="flex w-full flex-col items-center gap-2">{ending}</div>}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={NAV_BUTTON} onClick={onReplay}>
            <RotateCcw className="size-4" /> {t('Assistir de novo', 'Watch again')}
          </button>
          <button type="button" className="rounded-md px-2 py-1.5 text-sm text-stone-600 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:outline-none" onClick={onBack}>
            {t('Voltar à última parada', 'Back to the last stop')}
          </button>
        </div>
      </section>
    </div>
  )
}

/**
 * The split layout's side: the stop's place, title, text (typed like the dialog box) and photos,
 * then every stop of the story, first to last, to jump to.
 */
function SplitPanel({ slides, index, author, text, countdown, toggles, onGo, onPhoto, onShowText }: {
  slides: PlayerSlide[]
  index: number
  author: string
  text: ReactNode
  countdown: ReactNode
  /** The music and autoplay buttons. */
  toggles: ReactNode
  onGo: (index: number) => void
  onPhoto: (index: number) => void
  onShowText: () => void
}) {
  const slide = slides[index]
  const photos = slide.photos ?? []
  const current = useRef<HTMLLIElement>(null)
  // A block body: newer browsers return a promise from scrollIntoView, which isn't a cleanup.
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
  }, [index])

  return (
    <aside className="flex min-h-0 flex-1 flex-col overflow-y-auto border-stone-900 bg-piper-petroleum text-piper-ivory max-lg:border-t-4 lg:w-[26rem] lg:flex-none lg:border-l-4 xl:w-[30rem]">
      <section className="flex flex-col gap-3 p-5" aria-live="polite">
        <div className="flex items-center justify-between gap-2">
          <span className="bg-piper-gold px-1.5 py-0.5 font-pixel text-[8px] text-piper-petroleum">{author}</span>
          <span className="flex items-center gap-2 font-pixel text-[9px] text-piper-ivory/70 tabular-nums">
            {countdown}
            {index + 1} / {slides.length}
            <span className="flex gap-1">{toggles}</span>
          </span>
        </div>
        <h2 className="font-pixel text-xs leading-relaxed text-piper-gold">{slide.title}</h2>
        {slide.place && (
          <p className="flex items-center gap-1 text-sm text-piper-ivory/80">
            <MapPin className="size-4 shrink-0" aria-hidden /> {slide.place}
          </p>
        )}
        <button type="button" onClick={onShowText} aria-label={t('Mostrar o texto todo', 'Show the whole text')} className="min-h-18 cursor-pointer text-left font-pixel-body text-xl leading-snug whitespace-pre-line">
          {text}
        </button>
        {photos.length > 0 && (
          <div className={cn('grid gap-2', photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
            {photos.map((photo, position) => (
              <button
                key={photo.id}
                type="button"
                aria-label={`${t('Ver foto', 'See photo')} ${position + 1} ${t('de', 'of')} ${photos.length}`}
                onClick={() => onPhoto(position)}
                className={cn(
                  'overflow-hidden border-2 border-stone-900 bg-piper-ivory shadow-[3px_3px_0_0_#1c1917] hover:outline-2 hover:outline-piper-gold',
                  photos.length === 3 && position === 0 && 'col-span-2',
                )}
              >
                <img src={photo.url} alt="" className={cn('w-full object-cover', photos.length === 1 || (photos.length === 3 && position === 0) ? 'aspect-video' : 'aspect-square')} />
              </button>
            ))}
          </div>
        )}
      </section>
      <nav aria-label={t('Paradas da história', 'Story stops')} className="border-t-2 border-dashed border-piper-ivory/25 p-3">
        <p className="px-2 pb-2 font-pixel text-[8px] text-piper-ivory/60">{t('Paradas', 'Stops')}</p>
        <ol className="flex flex-col gap-1">
          {slides.map((stop, position) => (
            <li key={position} ref={position === index ? current : undefined}>
              <button
                type="button"
                onClick={() => onGo(position)}
                aria-current={position === index ? 'step' : undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm',
                  position === index ? 'bg-piper-ivory text-stone-900' : 'hover:bg-white/10',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center border-2 font-pixel text-[8px]',
                    position === index ? 'border-stone-900 bg-piper-gold' : position < index ? 'border-piper-mint text-piper-mint' : 'border-piper-ivory/50',
                  )}
                >
                  {position + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{stop.title}</span>
                  {stop.place && <span className={cn('block truncate text-xs', position === index ? 'text-stone-600' : 'text-piper-ivory/60')}>{stop.place}</span>}
                </span>
                {(stop.photos?.length ?? 0) > 0 && <ImageIcon className="size-4 shrink-0 opacity-60" aria-label={t('Com fotos', 'With photos')} />}
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  )
}
