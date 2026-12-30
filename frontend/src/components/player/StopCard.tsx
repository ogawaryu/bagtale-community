import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SlidePhoto } from '@/lib/stories'
import { countryMapUrl } from '@/lib/static-map'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** How long each photo stays in the corner card before the next. */
const PHOTO_MS = 3500
/** After arriving at a stop, the wait before its photos come to the middle of the map. */
const FEATURE_DELAY_MS = 400
/** The middle of the map: how much of it the photos take at most, and how big they get. */
const FEATURE_MAX_WIDTH = 0.8
const FEATURE_MAX_HEIGHT = 0.5
const FEATURE_MAX_PX = 520

/**
 * The corner card over the map: the stop's photos taking turns (a click opens the viewer on the one
 * showing), or, with none, a small static map of the country with the stop's pin. Once per stop,
 * when the character has arrived, the photos come from the corner to the middle of the map, grow,
 * go through each one, and go back to the corner (not with reduced motion). The player remounts it
 * per stop (`key`).
 */
export function StopCard({
  photos,
  point,
  country,
  paused,
  onOpen,
  className,
}: {
  photos: SlidePhoto[]
  point: { lng: number; lat: number }
  country?: string | null
  paused: boolean
  onOpen: (index: number) => void
  className?: string
}) {
  const [index, setIndex] = useState(0)
  const count = photos.length
  const card = useRef<HTMLButtonElement>(null)
  // In the middle of the map; `raised` keeps it over everything until it's back in the corner.
  const [featured, setFeatured] = useState(false)
  const [raised, setRaised] = useState(false)
  const shown = useRef(false)
  // The viewer (or walking on) sends it back at once.
  const big = featured && !paused

  // Once per stop, when the walk is over.
  useEffect(() => {
    if (count === 0 || paused || shown.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = setTimeout(() => {
      shown.current = true
      setIndex(0)
      setRaised(true)
      setFeatured(true)
    }, FEATURE_DELAY_MS)
    return () => clearTimeout(start)
  }, [count, paused])

  // Each photo once, then back to the corner.
  useEffect(() => {
    if (!featured) return
    const end = setTimeout(() => setFeatured(false), Math.max(count, 1) * PHOTO_MS)
    return () => clearTimeout(end)
  }, [featured, count])

  // From its corner to the middle of the map: measured on its own place (offsets ignore transforms).
  useLayoutEffect(() => {
    const element = card.current
    const map = element?.offsetParent as HTMLElement | null
    if (!element || !map) return
    if (!big) {
      element.style.transform = ''
      return
    }
    const scale = Math.min(
      (map.clientWidth * FEATURE_MAX_WIDTH) / element.offsetWidth,
      (map.clientHeight * FEATURE_MAX_HEIGHT) / element.offsetHeight,
      FEATURE_MAX_PX / element.offsetWidth,
    )
    // A little above the middle: the dialog box takes the bottom.
    const dx = map.clientWidth / 2 - (element.offsetLeft + element.offsetWidth / 2)
    const dy = map.clientHeight * 0.4 - (element.offsetTop + element.offsetHeight / 2)
    element.style.transform = `translate(${dx}px, ${dy}px) scale(${Math.max(scale, 1)})`
  }, [big])

  useEffect(() => {
    if (count < 2 || paused) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), PHOTO_MS)
    return () => clearInterval(timer)
  }, [count, paused])

  // `relative` first: the player's `absolute` in className must win (tailwind-merge keeps the last).
  const frame = (extra?: string) => cn('relative overflow-hidden border-2 border-stone-900 bg-piper-ivory shadow-[3px_3px_0_0_#1c1917]', extra, className)

  if (count === 0) {
    const url = countryMapUrl(point)
    if (!url) return null
    return (
      <div className={frame()}>
        <img src={url} alt={country ? `${t('Mapa', 'Map')}: ${country}` : t('Mapa da região', 'Map of the region')} className="size-full object-cover" />
      </div>
    )
  }

  const current = Math.min(index, count - 1)
  return (
    <button
      ref={card}
      type="button"
      aria-label={`${t('Ver foto', 'See photo')} ${current + 1} ${t('de', 'of')} ${count}`}
      onClick={() => onOpen(current)}
      onTransitionEnd={(event) => {
        if (event.propertyName === 'transform' && !big) setRaised(false)
      }}
      // `z-30` after the player's classes, so it wins over their `z-10` while it's in the middle.
      className={cn(
        frame(
          'cursor-zoom-in transition-transform duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] focus-visible:outline-2 focus-visible:outline-piper-gold motion-reduce:transition-none',
        ),
        raised && 'z-30',
      )}
    >
      {photos.map((photo, position) => (
        <img
          key={photo.id}
          src={photo.url}
          alt=""
          className={cn('absolute inset-0 size-full object-cover transition-opacity duration-700 motion-reduce:transition-none', position === current ? 'opacity-100' : 'opacity-0')}
        />
      ))}
      {count > 1 && (
        <span className="absolute inset-x-0 bottom-1 flex justify-center gap-1" aria-hidden>
          {photos.map((photo, position) => (
            <span key={photo.id} className={cn('size-1.5 border border-stone-900', position === current ? 'bg-piper-gold' : 'bg-piper-ivory/80')} />
          ))}
        </span>
      )}
    </button>
  )
}
