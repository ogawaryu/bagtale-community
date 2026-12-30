/**
 * A story card's cover when the trip has no photo: one of 20 pixel-art scenes of Brazil (praias,
 * trilhas, Pão de Açúcar, Pantanal, Amazônia…, by day and at sunset), drawn by
 */
export const COVER_COUNT = 20

function hashOf(seed: string): number {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash
}

const coverUrl = (index: number) => `/covers/${String((index % COVER_COUNT) + 1).padStart(2, '0')}.png`

export function coverFor(slug: string): string {
  return coverUrl(hashOf(slug))
}

/**
 * `count` different covers picked from `seed` (a story's id): a story without photos shows them as
 * its pile of prints, always the same ones for the same story.
 */
export function coversFor(seed: string, count: number): string[] {
  const start = hashOf(seed)
  // A step coprime with 20 visits different scenes before repeating.
  const step = [3, 7, 9, 11, 13][start % 5]
  return Array.from({ length: count }, (_, index) => coverUrl(start + index * step))
}
