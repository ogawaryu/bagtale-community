import { useState } from 'react'
import { PhotoViewer } from '@/components/player/PhotoViewer'
import type { SlidePhoto } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** Up to this many prints side by side; the next ones start a row below. */
const PER_ROW = 5
/** A story's card shows only this many, however many the trip has. */
const CARD_PHOTOS = 4
const ROWS = 3
export const PILE_MAX = PER_ROW * ROWS
/** A print's width, in % of the pile: five overlap a little across the row. */
const PRINT_WIDTH = 24
/** How far each row starts below the one above, in px (prints overlap downward too). */
const ROW_STEP = 92
/** Tilts and small vertical nudges, so no two neighbors lie the same way. */
const TILTS = [-9, 5, -3, 8, -6, 4, -8, 6, -4, 9]
const NUDGES = [14, 0, 20, 4, 16]

/** Where print `index` lies: left (%), top (px) and tilt (deg). */
function spot(index: number, count: number) {
  const row = Math.floor(index / PER_ROW)
  const inRow = Math.min(PER_ROW, count - row * PER_ROW)
  const column = index % PER_ROW
  // A row with fewer prints spreads them over the middle instead of leaving a gap on the right.
  const span = 100 - PRINT_WIDTH
  const step = inRow > 1 ? Math.min(span / (inRow - 1), span / (PER_ROW - 1) * 1.2) : 0
  const start = (span - step * (inRow - 1)) / 2
  return { left: start + step * column, top: row * ROW_STEP + NUDGES[column], rotate: TILTS[(index + row) % TILTS.length] }
}

/**
 * The trip's photos as printed snapshots scattered on a table, overlapping and tilted, five to a
 * row (the sixth starts the row below), at most three rows. Hovering
 * lifts one; clicking opens them all in the viewer.
 */
export function PhotoPile({ photos, title, compact = false, pixelated = false }: {
  photos: SlidePhoto[]
  title: string
  compact?: boolean
  /** Pixel-art covers (a story without photos): kept crisp. */
  pixelated?: boolean
}) {
  const [open, setOpen] = useState<number | null>(null)
  const shown = photos.slice(0, compact ? CARD_PHOTOS : PILE_MAX)
  if (shown.length === 0) return null

  // On a story's card: one row, smaller, just a picture of the trip (the card is what you click).
  if (compact)
    return (
      <ul className="relative mx-auto h-24 w-full" aria-hidden>
        {shown.map((photo, index) => {
          const place = spot(index, shown.length)
          return (
            <li key={photo.id} className="absolute max-w-24" style={{ left: `${place.left}%`, top: place.top / 2, width: `${PRINT_WIDTH}%`, rotate: `${place.rotate}deg`, zIndex: index }}>
              <span className="block bg-white p-1 pb-3 shadow-[0_4px_10px_rgba(0,0,0,0.3)]">
                <img src={photo.url} alt="" loading="lazy" className={cn('aspect-square w-full object-cover', pixelated && '[image-rendering:pixelated]')} />
              </span>
            </li>
          )
        })}
      </ul>
    )

  return (
    <>
      <ul
        className="relative mx-auto w-full max-w-md"
        // Each row adds its step; the last one needs a whole print's height (about 125 px).
        style={{ height: (Math.ceil(shown.length / PER_ROW) - 1) * ROW_STEP + 150 }}
        aria-label={t('Fotos da aventura', 'Adventure photos')}
      >
        {shown.map((photo, index) => {
          const place = spot(index, shown.length)
          return (
            <li
              key={photo.id}
              className="absolute max-w-32 transition-transform duration-200 hover:z-50 hover:scale-110 hover:rotate-0! motion-reduce:transition-none"
              style={{ left: `${place.left}%`, top: place.top, width: `${PRINT_WIDTH}%`, rotate: `${place.rotate}deg`, zIndex: index }}
            >
              <button
                type="button"
                aria-label={`${t('Ver foto', 'See photo')} ${index + 1} ${t('de', 'of')} ${photos.length}`}
                onClick={() => setOpen(index)}
                className="block w-full bg-white p-1.5 pb-5 shadow-[0_6px_14px_rgba(0,0,0,0.35)]"
              >
                <img src={photo.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              </button>
            </li>
          )
        })}
      </ul>
      {open !== null && <PhotoViewer photos={photos} start={open} title={title} onClose={() => setOpen(null)} />}
    </>
  )
}
