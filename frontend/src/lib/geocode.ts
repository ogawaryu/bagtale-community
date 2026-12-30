import { api } from './api'

// Address search goes through the backend (`/geo`), which counts each search against the plan's
// searches a day and calls Mapbox with the server's token: the browser's token only draws maps.

/** The fewest letters a search sends. Mirrors backend/src/geo/geo.dto.ts. */
export const MIN_QUERY_CHARS = 3

/** A city, neighborhood, region, country or spot found by the search. */
export type Place = {
  id: string
  name: string
  /** Where it is ("São Paulo, Brasil"). */
  description: string
  center: [number, number]
  bbox?: [number, number, number, number]
}

/**
 * Places matching what was typed. `session` groups one search's keystrokes (it counts once);
 * `near` is where the map is looking when zoomed in on a city, to find spots around it.
 */
export function searchPlaces(query: string, session: string, near: { lng: number; lat: number } | null, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q: query, session })
  if (near) {
    params.set('lng', String(near.lng))
    params.set('lat', String(near.lat))
  }
  return api<Place[]>(`/geo/search?${params}`, { signal })
}

/** The neighborhood or city at a point, to name a new slide's place; null when unknown or out of searches. */
export async function placeName(point: { lng: number; lat: number }): Promise<string | null> {
  try {
    const params = new URLSearchParams({ lng: String(point.lng), lat: String(point.lat) })
    return (await api<{ name: string | null }>(`/geo/reverse?${params}`)).name
  } catch {
    return null
  }
}
