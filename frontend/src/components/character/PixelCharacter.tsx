import type { Look } from '@/lib/look'
import { characterRects, type Step } from './draw'

/** The adventurer as crisp pixel-art SVG, `scale` screen pixels per drawing pixel. */
export function PixelCharacter({ look, step = 0, scale = 4, className }: { look: Look; step?: Step; scale?: number; className?: string }) {
  return (
    <svg viewBox="-10 -31 20 32" width={20 * scale} height={32 * scale} shapeRendering="crispEdges" aria-hidden className={className}>
      {characterRects(look, step).map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={rect.fill} />)}
    </svg>
  )
}
