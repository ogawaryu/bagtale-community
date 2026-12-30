import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { SlidePhoto } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** A slide's photos big, one at a time: arrows, ←/→, a swipe on phones; Esc closes. */
export function PhotoViewer({ photos, start, title, onClose }: { photos: SlidePhoto[]; start: number; title: string; onClose: () => void }) {
  const [index, setIndex] = useState(start)
  const touch = useRef<number | null>(null)
  const photo = photos[index]
  const go = (to: number) => setIndex((to + photos.length) % photos.length)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(index + 1)
      else if (event.key === 'ArrowLeft') go(index - 1)
      else return
      // The player's own arrows (next slide) must not see these.
      event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (!photo) return null

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[min(92vw,640px)] gap-3 border-4 border-piper-ivory bg-piper-petroleum p-3 text-piper-ivory sm:max-w-[min(92vw,640px)]">
        <DialogTitle className="pr-8 font-pixel text-[10px] leading-relaxed text-piper-gold">{title}</DialogTitle>
        <DialogDescription className="sr-only">{t('Foto', 'Photo')} {index + 1} {t('de', 'of')} {photos.length}</DialogDescription>
        <div
          className="relative flex items-center justify-center"
          onTouchStart={(event) => { touch.current = event.touches[0].clientX }}
          onTouchEnd={(event) => {
            if (touch.current === null) return
            const moved = event.changedTouches[0].clientX - touch.current
            if (Math.abs(moved) > 40) go(index + (moved < 0 ? 1 : -1))
            touch.current = null
          }}
        >
          <img src={photo.url} alt={`${t('Foto', 'Photo')} ${index + 1} ${t('de', 'of')} ${photos.length}`} width={photo.width} height={photo.height} className="max-h-[70vh] w-auto max-w-full rounded [image-rendering:auto]" />
          {photos.length > 1 && (
            <>
              <button type="button" aria-label={t('Foto anterior', 'Previous photo')} onClick={() => go(index - 1)} className="absolute left-1 flex size-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" aria-label={t('Próxima foto', 'Next photo')} onClick={() => go(index + 1)} className="absolute right-1 flex size-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
                <ChevronRight className="size-5" />
              </button>
            </>
          )}
        </div>
        {photos.length > 1 && (
          <div className="flex items-center justify-center gap-2">
            {photos.map((item, position) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${t('Ver foto', 'See photo')} ${position + 1}`}
                aria-current={position === index}
                onClick={() => setIndex(position)}
                className={cn('size-12 overflow-hidden rounded border-2', position === index ? 'border-piper-gold' : 'border-transparent opacity-60 hover:opacity-100')}
              >
                <img src={item.url} alt="" className="size-full object-cover" />
              </button>
            ))}
            <span className="ml-2 font-pixel text-[10px] tabular-nums">{index + 1} / {photos.length}</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
