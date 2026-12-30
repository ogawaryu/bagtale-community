import { useQuery } from '@tanstack/react-query'
import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { PhotoCropDialog } from '@/components/stories/PhotoCropDialog'
import { readPhoto } from '@/lib/photo'
import { handlePlanLimit, planQuery } from '@/lib/plan'
import { PHOTOS_PER_SLIDE, useAddPhoto, useRemovePhoto, type SlidePhoto } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const TILE = 'relative aspect-square overflow-hidden rounded-lg border bg-muted'

/**
 * The slide's photos, under its text: up to the limit per slide, each with ✕ to
 * remove, and "+ Foto" while there's room. Each picked photo is framed in 4:3 first
 * (PhotoCropDialog) and goes up as 640×480 (the backend makes the final WebP), independent of the dialog's "Salvar".
 */
export function SlidePhotos({ storyId, slideId, photos, locked }: { storyId: string; slideId: string; photos: SlidePhoto[]; locked: boolean }) {
  const add = useAddPhoto(storyId, slideId)
  const remove = useRemovePhoto(storyId, slideId)
  const input = useRef<HTMLInputElement>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  // The picked photos still waiting to be framed, after the one in the dialog.
  const [queue, setQueue] = useState<File[]>([])
  const [framing, setFraming] = useState<{ bitmap: ImageBitmap; url: string } | null>(null)
  const plan = useQuery(planQuery).data?.plan
  const limit = Math.min(plan?.maxPhotosPerSlide ?? PHOTOS_PER_SLIDE, PHOTOS_PER_SLIDE)
  const room = limit - photos.length
  const fail = (error: unknown) => {
    if (!handlePlanLimit(error)) toast.error(error instanceof Error ? error.message : t('Não foi possível enviar a foto.', "Couldn't upload the photo."))
  }

  function pick(files: FileList | null) {
    void frameNext(Array.from(files ?? []).slice(0, room))
    if (input.current) input.current.value = ''
  }

  /**
   * Opens the next photo in line in the crop dialog. One the browser can't read (HEIC on Chrome)
   * goes up as it is, for the backend to cut to 4:3 from the centre.
   */
  async function frameNext(files: File[]) {
    for (let index = 0; index < files.length; index += 1) {
      const bitmap = await readPhoto(files[index])
      if (bitmap) {
        setQueue(files.slice(index + 1))
        setFraming({ bitmap, url: URL.createObjectURL(files[index]) })
        return
      }
      try {
        await add.mutateAsync(files[index])
      } catch (error) {
        fail(error)
        return
      }
    }
    setQueue([])
  }

  function closeFraming() {
    if (framing) {
      framing.bitmap.close()
      URL.revokeObjectURL(framing.url)
    }
    setFraming(null)
  }

  async function upload(photo: Blob) {
    try {
      await add.mutateAsync(photo)
      closeFraming()
      await frameNext(queue)
    } catch (error) {
      fail(error)
      closeFraming()
      setQueue([])
    }
  }

  async function drop(photo: SlidePhoto) {
    setRemoving(photo.id)
    try {
      await remove.mutateAsync(photo.id)
    } catch (error) {
      fail(error)
    } finally {
      setRemoving(null)
    }
  }

  if (locked && photos.length === 0) return null

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{t('Fotos', 'Photos')}</span>
        <span className="text-xs text-muted-foreground">
          {photos.length}/{Math.max(limit, photos.length)}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <li key={photo.id} className={TILE}>
            <img src={photo.url} alt={t(`Foto ${index + 1} do slide`, `Slide photo ${index + 1}`)} width={photo.width} height={photo.height} loading="lazy" className="size-full object-cover" />
            {!locked && (
              <button
                type="button"
                aria-label={`${t('Remover foto', 'Remove photo')} ${index + 1}`}
                disabled={removing === photo.id}
                onClick={() => void drop(photo)}
                className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-destructive disabled:opacity-60"
              >
                {removing === photo.id ? <LoaderCircle className="size-4 animate-spin" /> : <X className="size-4" />}
              </button>
            )}
          </li>
        ))}
        {!locked && room > 0 && (
          <li className={cn(TILE, 'border-dashed bg-transparent')}>
            <button
              type="button"
              disabled={add.isPending}
              onClick={() => input.current?.click()}
              className="flex size-full flex-col items-center justify-center gap-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none"
            >
              {add.isPending ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              {add.isPending ? t('Enviando…', 'Uploading…') : t('Foto', 'Photo')}
            </button>
            <input ref={input} type="file" accept="image/*" multiple={room > 1} className="sr-only" tabIndex={-1} onChange={(event) => pick(event.target.files)} />
          </li>
        )}
      </ul>
      {framing && <PhotoCropDialog bitmap={framing.bitmap} url={framing.url} onCancel={() => { closeFraming(); setQueue([]) }} onConfirm={upload} />}
    </div>
  )
}
