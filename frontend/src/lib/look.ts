export const BODIES = ['man', 'woman'] as const
export const HATS = ['none', 'cap', 'explorer', 'straw', 'beanie', 'crown', 'pirate'] as const
export const ACCESSORIES = ['none', 'camera', 'binoculars', 'map', 'compass', 'lantern'] as const

export const SHIRT_COLORS = ['#e879a6', '#38bdf8', '#a3e635', '#fb923c', '#a78bfa', '#facc15', '#f87171', '#2dd4bf', '#334155', '#f5f5f4'] as const
export const HAIR_COLORS = ['#1c1917', '#44403c', '#57534e', '#7c2d12', '#b91c1c', '#f59e0b', '#fde68a', '#e7e5e4', '#7c3aed', '#0e7490'] as const
export const PANTS_COLORS = ['#1e293b', '#334155', '#44403c', '#1e3a5f', '#3f3f46'] as const
export const SHOES_COLORS = ['#f8fafc', '#1c1917', '#57534e', '#7c2d12', '#334155'] as const

export type Look = {
  body: (typeof BODIES)[number]
  shirt: (typeof SHIRT_COLORS)[number]
  hair: (typeof HAIR_COLORS)[number]
  pants: (typeof PANTS_COLORS)[number]
  shoes: (typeof SHOES_COLORS)[number]
  hat: (typeof HATS)[number]
  accessory: (typeof ACCESSORIES)[number]
}

export const DEFAULT_LOOK: Look = {
  body: 'man', shirt: '#38bdf8', hair: '#1c1917', pants: '#1e293b', shoes: '#f8fafc', hat: 'none', accessory: 'none',
}

function includes<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && options.includes(value as T)
}

/** Makes persisted data from older versions safe for the current fixed-option editor and API. */
export function normalizeLook(value: unknown): Look {
  const look = value && typeof value === 'object' ? value as Partial<Record<keyof Look, unknown>> : {}
  return {
    body: includes(BODIES, look.body) ? look.body : DEFAULT_LOOK.body,
    shirt: includes(SHIRT_COLORS, look.shirt) ? look.shirt : DEFAULT_LOOK.shirt,
    hair: includes(HAIR_COLORS, look.hair) ? look.hair : DEFAULT_LOOK.hair,
    pants: includes(PANTS_COLORS, look.pants) ? look.pants : DEFAULT_LOOK.pants,
    shoes: includes(SHOES_COLORS, look.shoes) ? look.shoes : DEFAULT_LOOK.shoes,
    hat: includes(HATS, look.hat) ? look.hat : DEFAULT_LOOK.hat,
    accessory: includes(ACCESSORIES, look.accessory) ? look.accessory : DEFAULT_LOOK.accessory,
  }
}
