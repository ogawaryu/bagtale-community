import { useEffect, useMemo, useState } from 'react'
import backpack from '@/assets/backpack.png'
import { characterRects, type Step } from '@/components/character/draw'
import { DEFAULT_LOOK } from '@/lib/look'
import { t } from '@/lib/i18n'

const WALK: Step[] = [0, 1, 0, 2]

/** The scene's grid: drawn in pixels and scaled as SVG, so it stays crisp at any size. */
const W = 128
const H = 180
const HORIZON = 96

type Rect = { x: number; y: number; w: number; h: number; fill: string }

const VALLEY = drawValley()

/**
 * A pixel-art valley (sky, sun, clouds, mountains, a river and a
 * trail) with the adventurer walking on the trail, under the promise; the backpack-and-name
 * logo on top. It covers the column (a strip on top on phones).
 */
export function AuthScene() {
  const step = useWalk()
  const adventurer = useMemo(() => characterRects(DEFAULT_LOOK, step), [step])
  return (
    <aside className="relative h-44 overflow-hidden bg-[#1f3a2b] sm:h-56 lg:sticky lg:top-0 lg:h-dvh">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        role="img"
        aria-label={t(
          'Um vale em pixel art, com rio, montanhas e o aventureiro de mochila andando pela trilha',
          'A pixel-art valley with a river, mountains and the backpacker walking along the trail',
        )}
        className="absolute inset-0 size-full"
      >
        {VALLEY.map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={rect.fill} />)}
        <g transform="translate(64 118) scale(0.5)">
          {adventurer.map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={rect.fill} />)}
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 hidden h-2/5 bg-linear-to-t from-[#14271d] via-[#14271d]/80 to-transparent lg:block" />
      <div className="absolute top-3 left-3 flex items-center gap-2 border-2 border-[#1c1917] bg-[#f5ebd2] px-2.5 py-1.5 shadow-[3px_3px_0_0_#1c1917] lg:top-8 lg:left-10">
        <img src={backpack} alt="" className="size-7 [image-rendering:pixelated]" />
        <span className="font-pixel text-xs tracking-wider text-[#1f3a2b]">BAGTALE</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 hidden flex-col gap-3 p-10 text-piper-ivory lg:flex xl:p-14">
        <p className="font-pixel text-xl leading-relaxed xl:text-2xl">{t('Suas viagens viram aventura.', 'Your trips become adventures.')}</p>
        <p className="font-pixel-body text-2xl leading-none text-piper-ivory/80">{t('Conte cada parada como um RPG, no mapa.', 'Tell each stop like an RPG, on the map.')}</p>
      </div>
    </aside>
  )
}

/** The walking frames, or standing still with reduced motion. */
function useWalk(): Step {
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setFrame((current) => (current + 1) % WALK.length), 220)
    return () => window.clearInterval(timer)
  }, [])
  return WALK[frame]
}

/** Everything but the adventurer, back to front (drawn once). */
function drawValley(): Rect[] {
  const rects: Rect[] = []
  const r = (x: number, y: number, w: number, h: number, fill: string) => rects.push({ x, y, w, h, fill })
  /** A layer of 1-px columns from `top(x)` down to `bottom`. */
  const ridge = (top: (x: number) => number, bottom: number, fill: string) => {
    for (let x = 0; x < W; x++) {
      const y = Math.round(top(x))
      if (y < bottom) r(x, y, 1, bottom - y, fill)
    }
  }

  // Sky in bands, each seam dithered.
  const sky = ['#4f9fc4', '#6bb3d4', '#80bedb', '#9dd3df', '#b6f0e3', '#d6f2df', '#f5ebd2']
  const band = Math.ceil(HORIZON / sky.length)
  sky.forEach((color, index) => r(0, index * band, W, band, color))
  sky.slice(1).forEach((color, index) => {
    for (let x = (index % 2); x < W; x += 2) r(x, (index + 1) * band - 1, 1, 1, color)
  })

  // Sun, with a soft ring.
  const disc = (cx: number, cy: number, radius: number, fill: string) => {
    for (let dy = -radius; dy <= radius; dy++) {
      const half = Math.round(Math.sqrt(radius * radius - dy * dy))
      r(cx - half, cy + dy, half * 2 + 1, 1, fill)
    }
  }
  disc(98, 30, 10, '#fdf3d0')
  disc(98, 30, 7, '#fff8e1')

  // Clouds: rows of [dx, width] from the cloud's left edge.
  const cloud = (x: number, y: number, rows: [number, number][], fill: string, shade: string) => {
    rows.forEach(([dx, width], row) => r(x + dx, y + row, width, 1, row === rows.length - 1 ? shade : fill))
  }
  const puffy: [number, number][] = [[6, 6], [3, 13], [1, 19], [0, 24], [2, 20]]
  const thin: [number, number][] = [[3, 8], [0, 15], [2, 11]]
  cloud(8, 18, puffy, '#ffffff', '#d6f2df')
  cloud(70, 44, puffy, '#fdfbf3', '#d6f2df')
  cloud(44, 10, thin, '#ffffff', '#cfe9e6')
  cloud(104, 60, thin, '#fdfbf3', '#d6f2df')

  // Birds.
  for (const [x, y] of [[30, 40], [36, 36], [58, 30], [112, 14]]) {
    r(x, y, 1, 1, '#2c4a3c'); r(x + 1, y + 1, 1, 1, '#2c4a3c'); r(x + 2, y, 1, 1, '#2c4a3c')
  }

  // Mountains: hazy far peaks with snow, then the nearer range.
  const far = (x: number) => 74 + 9 * Math.sin(x * 0.09) + 5 * Math.sin(x * 0.23 + 1)
  ridge(far, HORIZON + 4, '#7fb0c0')
  for (let x = 0; x < W; x++) {
    const peak = far(x)
    if (peak < 70) r(x, Math.round(peak), 1, Math.max(1, Math.round((70 - peak) / 2)), '#eef6f4')
  }
  ridge((x) => 86 + 7 * Math.sin(x * 0.07 + 2) + 3 * Math.sin(x * 0.21), HORIZON + 6, '#5d9a8a')

  // The valley floor and the river winding toward the viewer.
  r(0, HORIZON, W, H - HORIZON, '#91b777')
  for (let y = HORIZON + 1; y < 150; y++) {
    const center = 64 + 16 * Math.sin((y - HORIZON) * 0.11)
    const width = 1 + Math.round((y - HORIZON) * 0.22)
    r(Math.round(center - width / 2), y, width, 1, '#80bedb')
    if (y % 3 === 0) r(Math.round(center - width / 4), y, Math.max(1, Math.round(width / 3)), 1, '#b6f0e3')
  }

  // Fields in stripes on the valley floor.
  for (let y = HORIZON + 6; y < 140; y += 7) {
    for (let x = (y % 2) * 3; x < W; x += 6) r(x, y, 2, 1, '#7fa766')
  }

  // Forested slopes framing the valley, with pines along their edge.
  const slope = (x: number) => 168 - 1.55 * Math.abs(x - 64) + 3 * Math.sin(x * 0.5)
  ridge(slope, H, '#365c45')
  ridge((x) => slope(x) + 10, H, '#2b4c39')
  for (let x = 2; x < W; x += 5) {
    const base = Math.round(slope(x)) + 2
    if (base > H || Math.abs(x - 64) < 24) continue
    for (let row = 0; row < 8; row++) {
      const half = Math.floor(row / 2)
      r(x - half, base - 8 + row, half * 2 + 1, 1, row % 3 === 2 ? '#2b4c39' : '#1f3a2b')
    }
    r(x, base, 1, 2, '#76583d')
  }

  // The trail from the viewer's feet down into the valley.
  for (let y = 112; y < H; y++) {
    const center = 64 + 3 * Math.sin(y * 0.2)
    const width = 2 + Math.round((y - 112) * 0.28)
    r(Math.round(center - width / 2), y, width, 1, '#d8c69c')
    if (y % 4 === 0) r(Math.round(center - width / 2) + 1, y, 1, 1, '#e9ddbe')
  }

  // Foreground bushes on both sides.
  for (const [x, y] of [[0, 150], [10, 158], [96, 154], [110, 148], [118, 160], [24, 168]]) {
    r(x + 2, y, 8, 2, '#5f8123'); r(x, y + 2, 12, 4, '#4f6e1d'); r(x + 3, y + 1, 2, 1, '#91b777')
  }
  return rects
}
