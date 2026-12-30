import { t } from './i18n'
/**
 * Every slide photo is stored at 640×480 (4:3): the person frames it in the crop dialog, the browser
 * cuts that part out at this size, and the backend makes the final WebP (and cuts anything else to
 * it from the centre). Mirrors PHOTO_WIDTH/PHOTO_HEIGHT in `backend/src/storage/photo.ts`.
 */
export const PHOTO_WIDTH = 640
export const PHOTO_HEIGHT = 480

/** The picture upright as the camera saw it, or null when the browser can't read it (HEIC on Chrome). */
export async function readPhoto(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return null
  }
}

/**
 * The part of `bitmap` that starts at (`x`, `y`) and is `width` wide (its own pixels; the height
 * follows from 4:3), drawn at 640×480 and encoded as WebP (JPEG where the browser can't write WebP).
 */
export async function cropPhoto(bitmap: ImageBitmap, x: number, y: number, width: number): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_WIDTH
  canvas.height = PHOTO_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error(t('Não foi possível preparar a foto.', "Couldn't prepare the photo."))
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, x, y, width, (width * PHOTO_HEIGHT) / PHOTO_WIDTH, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9))
  const blob = (await encode('image/webp')) ?? (await encode('image/jpeg'))
  if (!blob) throw new Error(t('Não foi possível preparar a foto.', "Couldn't prepare the photo."))
  return blob
}
