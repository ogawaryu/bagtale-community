import sharp from 'sharp';
import { processPhoto } from './photo.js';

/** A noisy picture (compresses like a real photo, not a flat color). */
async function picture(
  width: number,
  height: number,
  format: 'jpeg' | 'png' = 'jpeg',
  orientation?: number,
) {
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i += 1)
    noise[i] = (i * 7919 + (i >> 5) * 31) % 256;
  const image = sharp(noise, { raw: { width, height, channels: 3 } });
  if (orientation) image.withMetadata({ orientation });
  return format === 'png'
    ? image.png().toBuffer()
    : image.jpeg({ quality: 95 }).toBuffer();
}

describe('processPhoto', () => {
  it('stores a big photo at 640×480 as WebP, much lighter', async () => {
    const input = await picture(4000, 3000);
    const photo = await processPhoto(input);
    expect({ width: photo.width, height: photo.height }).toEqual({
      width: 640,
      height: 480,
    });
    expect((await sharp(photo.data).metadata()).format).toBe('webp');
    expect(photo.bytes).toBeLessThan(input.length / 10);
  });

  it('cuts another shape to 4:3 from the centre, and enlarges a small one', async () => {
    for (const [width, height] of [
      [1200, 400],
      [400, 1200],
      [300, 200],
    ]) {
      const photo = await processPhoto(await picture(width, height, 'png'));
      expect({ width: photo.width, height: photo.height }).toEqual({
        width: 640,
        height: 480,
      });
    }
  });

  it('turns a photo upright from its EXIF orientation and drops the metadata', async () => {
    // Orientation 6: the camera was turned; stored 480 wide by 640 tall, it is 640×480 upright.
    const photo = await processPhoto(await picture(480, 640, 'jpeg', 6));
    expect({ width: photo.width, height: photo.height }).toEqual({
      width: 640,
      height: 480,
    });
    const metadata = await sharp(photo.data).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
  });

  it('refuses what is not a picture', async () => {
    await expect(
      processPhoto(Buffer.from('not an image')),
    ).rejects.toMatchObject({ status: 400 });
  });
});
