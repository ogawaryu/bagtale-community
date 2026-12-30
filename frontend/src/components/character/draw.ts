import type { Look } from '@/lib/look'

const COLORS = { outline: '#1c1917', skin: '#f5c9a0', skinShade: '#d99b73', pack: '#92400e', packStrap: '#78350f', metal: '#d6d3d1', lens: '#67e8f9', paper: '#fef3c7' }

export type PixelPainter = { clear(): unknown; rect(x: number, y: number, width: number, height: number): { fill(color: string): unknown } }
export type Step = 0 | 1 | 2

/** The adventurer with the origin at their feet, facing the viewer. */
export function drawCharacter(g: PixelPainter, look: Look, step: Step = 0) {
  g.clear()
  const r = (x: number, y: number, w: number, h: number, color: string) => g.rect(x, y, w, h).fill(color)
  // Walking: the lifted foot rises 2 px and the opposite arm swings forward (1 px up).
  const left = step === 1 ? -2 : 0
  const right = step === 2 ? -2 : 0
  const leftArm = step === 2 ? -1 : step === 1 ? 1 : 0
  const rightArm = -leftArm

  r(-9, -15, 18, 9, COLORS.pack)
  r(-4, -6 + left, 3, 5, look.pants)
  r(1, -6 + right, 3, 5, look.pants)
  r(-5, -2 + left, 4, 2, look.shoes)
  r(1, -2 + right, 4, 2, look.shoes)
  if (look.body === 'woman') {
    r(-5, -15, 10, 5, look.shirt)
    r(-6, -10, 12, 5, look.shirt)
  } else r(-6, -15, 12, 10, look.shirt)
  r(-8, -14 + leftArm, 2, 7, look.shirt); r(6, -14 + rightArm, 2, 7, look.shirt)
  r(-8, -7 + leftArm, 2, 2, COLORS.skin); r(6, -7 + rightArm, 2, 2, COLORS.skin)
  r(-5, -15, 2, 9, COLORS.packStrap); r(3, -15, 2, 9, COLORS.packStrap)
  r(-5, -24, 10, 9, COLORS.skin)
  r(-5, -26, 10, 3, look.hair)
  r(-5, -24, 2, look.body === 'woman' ? 9 : 4, look.hair)
  r(3, -24, 2, look.body === 'woman' ? 9 : 4, look.hair)
  r(-3, -20, 1, 2, COLORS.outline); r(2, -20, 1, 2, COLORS.outline); r(-1, -17, 2, 1, COLORS.skinShade)

  if (look.hat === 'cap') { r(-6, -28, 11, 3, look.shirt); r(4, -26, 4, 1, look.shirt) }
  else if (look.hat === 'explorer') { r(-7, -28, 14, 2, '#a16207'); r(-5, -30, 10, 3, '#ca8a04'); r(-5, -27, 10, 1, COLORS.outline) }
  else if (look.hat === 'straw') { r(-8, -27, 16, 2, '#facc15'); r(-5, -30, 10, 3, '#fde047'); r(-5, -27, 10, 1, '#b45309') }
  else if (look.hat === 'beanie') { r(-5, -29, 10, 4, look.shirt); r(-6, -26, 12, 2, look.shirt) }
  else if (look.hat === 'crown') { r(-5, -29, 10, 3, '#facc15'); r(-5, -31, 2, 2, '#facc15'); r(-1, -31, 2, 2, '#facc15'); r(3, -31, 2, 2, '#facc15'); r(-1, -28, 2, 1, '#ef4444') }
  else if (look.hat === 'pirate') { r(-8, -28, 16, 2, COLORS.outline); r(-5, -31, 10, 3, COLORS.outline); r(-1, -30, 2, 2, '#f5f5f4') }

  if (look.accessory === 'camera') { r(-3, -13, 6, 5, COLORS.outline); r(-2, -12, 4, 3, COLORS.metal); r(-1, -12, 2, 2, COLORS.lens) }
  else if (look.accessory === 'binoculars') { r(-4, -13, 3, 5, COLORS.outline); r(1, -13, 3, 5, COLORS.outline); r(-1, -12, 2, 2, COLORS.metal) }
  else if (look.accessory === 'map') { r(-4, -13, 8, 5, COLORS.paper); r(-1, -13, 1, 5, '#d97706'); r(2, -13, 1, 5, '#d97706') }
  else if (look.accessory === 'compass') { r(-3, -13, 6, 5, '#a16207'); r(-2, -12, 4, 3, COLORS.paper); r(0, -12, 1, 2, '#dc2626') }
  else if (look.accessory === 'lantern') { r(-2, -14, 4, 1, COLORS.outline); r(-3, -13, 6, 5, COLORS.outline); r(-2, -12, 4, 3, '#fbbf24') }
}

export type Rect = { x: number; y: number; w: number; h: number; fill: string }
export function characterRects(look: Look, step: Step = 0): Rect[] {
  const rects: Rect[] = []
  drawCharacter({ clear: () => rects.splice(0), rect: (x, y, w, h) => ({ fill: (fill: string) => rects.push({ x, y, w, h, fill }) }) }, look, step)
  return rects
}
