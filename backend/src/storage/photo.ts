import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

/** The biggest file accepted before compression. */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/**
 * Every photo is stored at this size (4:3): the app and the admin API crop it to this frame before
 * it goes up, and anything else is cut to it from the centre.
 */
export const PHOTO_WIDTH = 640;
export const PHOTO_HEIGHT = 480;
export const PHOTOS_PER_SLIDE = 3;
/** Larger images are refused before decoding (a "decompression bomb" stays small on disk). */
const MAX_PIXELS = 50_000_000;
const ACCEPTED = new Set([
  'jpeg',
  'png',
  'webp',
  'gif',
  'avif',
  'heif',
  'tiff',
]);

export type Photo = {
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
};

/**
 * Makes a photo light for the web: turned upright as the camera saw it (EXIF), cut to 4:3 from the
 * centre and sized to exactly 640×480 (the app crops it to that first), re-encoded as WebP at a
 * quality that looks the same at that size, and stripped of metadata (no GPS or camera data). An
 * animated GIF keeps its first frame.
 */
export async function processPhoto(input: Buffer): Promise<Photo> {
  let format: string | undefined;
  try {
    ({ format } = await sharp(input, {
      limitInputPixels: MAX_PIXELS,
    }).metadata());
  } catch {
    format = undefined;
  }
  if (!format || !ACCEPTED.has(format))
    throw new BadRequestException(
      'Envie uma foto em JPG, PNG, WEBP, GIF, AVIF ou HEIC.',
    );
  try {
    const { data, info } = await sharp(input, {
      limitInputPixels: MAX_PIXELS,
      animated: false,
    })
      .rotate()
      .resize({
        width: PHOTO_WIDTH,
        height: PHOTO_HEIGHT,
        fit: 'cover',
        position: 'centre',
      })
      .webp({ quality: 78, effort: 6, smartSubsample: true })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, bytes: data.length };
  } catch {
    throw new BadRequestException(
      'Não foi possível ler essa foto. Tente outra ou tire um print dela.',
    );
  }
}
