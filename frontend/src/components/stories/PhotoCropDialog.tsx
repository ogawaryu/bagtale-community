import { LoaderCircle, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cropPhoto, PHOTO_HEIGHT, PHOTO_WIDTH } from '@/lib/photo'
import { t } from '@/lib/i18n'

/** How far in the zoom goes, from the picture just covering the frame. */
const MAX_ZOOM = 3

type View = { zoom: number; x: number; y: number }

/**
 * Frames a photo in the 4:3 it's stored at: drag to move it, the slider (or the mouse wheel) to
 * zoom; the frame is always covered. "Usar foto" hands back the framed part at 640×480.
 */
export function PhotoCropDialog({ bitmap, url, onCancel, onConfirm }: {
  bitmap: ImageBitmap
  /** The same picture, for the preview (`<img>` turns it upright like the bitmap). */
  url: string
  onCancel: () => void
  onConfirm: (photo: Blob) => Promise<void>
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [frameWidth, setFrameWidth] = useState(0)
  // Null until the person moves or zooms: the picture shows centred.
  const [moved, setMoved] = useState<View | null>(null)
  const [saving, setSaving] = useState(false)
  const drag = useRef<{ id: number; x: number; y: number; view: View } | null>(null)

  const frameHeight = (frameWidth * PHOTO_HEIGHT) / PHOTO_WIDTH
  // The scale at which the picture just covers the frame; zoom multiplies it.
  const cover = frameWidth ? Math.max(frameWidth / bitmap.width, frameHeight / bitmap.height) : 1
  const view = moved ?? { zoom: 1, x: (frameWidth - bitmap.width * cover) / 2, y: (frameHeight - bitmap.height * cover) / 2 }
  const scale = cover * view.zoom

  // Measured once the frame is in the page (the dialog mounts its content a moment after opening),
  // and again on every resize, which centres the picture again.
  const observer = useRef<ResizeObserver | null>(null)
  const measure = useCallback((element: HTMLDivElement | null) => {
    observer.current?.disconnect()
    frame.current = element
    if (!element) return
    observer.current = new ResizeObserver(() => {
      setFrameWidth(element.clientWidth)
      setMoved(null)
    })
    observer.current.observe(element)
  }, [])

  /** Keeps the frame covered: the picture's edges never come inside it. */
  const clamp = (next: View): View => {
    const s = cover * next.zoom
    return {
      zoom: next.zoom,
      x: Math.min(0, Math.max(frameWidth - bitmap.width * s, next.x)),
      y: Math.min(0, Math.max(frameHeight - bitmap.height * s, next.y)),
    }
  }

  /** Zooms keeping the frame's centre on the same spot of the picture. */
  const zoomTo = (zoom: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, zoom))
    const ratio = next / view.zoom
    const cx = frameWidth / 2
    const cy = frameHeight / 2
    setMoved(clamp({ zoom: next, x: cx - (cx - view.x) * ratio, y: cy - (cy - view.y) * ratio }))
  }

  async function confirm() {
    setSaving(true)
    try {
      await onConfirm(await cropPhoto(bitmap, -view.x / scale, -view.y / scale, frameWidth / scale))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('Enquadrar a foto', 'Frame the photo')}</DialogTitle>
          <DialogDescription>{t('Arraste para escolher a parte que aparece e use o zoom para aproximar.', 'Drag to choose the part that shows and use the zoom to get closer.')}</DialogDescription>
        </DialogHeader>
        <div
          ref={measure}
          className="relative aspect-[4/3] w-full cursor-grab touch-none overflow-hidden rounded-lg bg-muted select-none active:cursor-grabbing"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, view }
          }}
          onPointerMove={(event) => {
            const start = drag.current
            if (!start || start.id !== event.pointerId) return
            setMoved(clamp({ ...start.view, x: start.view.x + event.clientX - start.x, y: start.view.y + event.clientY - start.y }))
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(event) => zoomTo(view.zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1))}
        >
          {frameWidth > 0 && (
            <img
              src={url}
              alt={t('Foto a enquadrar', 'Photo to frame')}
              draggable={false}
              className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left"
              style={{ width: bitmap.width, height: bitmap.height, transform: `translate(${view.x}px, ${view.y}px) scale(${scale})` }}
            />
          )}
          {/* Rule of thirds, to help framing. */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden>
            {Array.from({ length: 9 }, (_, index) => (
              <span key={index} className="border border-white/25" />
            ))}
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm text-muted-foreground">
          <ZoomOut className="size-4 shrink-0" aria-hidden />
          <input
            type="range"
            aria-label="Zoom"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={view.zoom}
            onChange={(event) => zoomTo(Number(event.target.value))}
            className="w-full accent-primary"
          />
          <ZoomIn className="size-4 shrink-0" aria-hidden />
        </label>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onCancel}>{t('Cancelar', 'Cancel')}</Button>
          <Button disabled={saving || !frameWidth} onClick={() => void confirm()}>
            {saving ? <><LoaderCircle className="animate-spin" /> {t('Enviando…', 'Uploading…')}</> : t('Usar foto', 'Use photo')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
