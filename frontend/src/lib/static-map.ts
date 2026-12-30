// A picture of a story's map (Mapbox Static Images API): the trail and the numbered stops. The
// public page shows it until the visitor presses "Assistir": an image costs far less than loading
// the interactive map, and the browser caches it.
const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
const STYLE = 'mapbox/outdoors-v12'
const TRAIL = 'F2A900'
const PIN = '517278'

/** Google's polyline encoding (precision 5), which the API takes for paths. */
function encodePolyline(points: Array<{ lng: number; lat: number }>): string {
  let output = ''
  let lastLat = 0
  let lastLng = 0
  const encode = (value: number) => {
    let rest = value < 0 ? ~(value << 1) : value << 1
    let chunk = ''
    while (rest >= 0x20) {
      chunk += String.fromCharCode((0x20 | (rest & 0x1f)) + 63)
      rest >>= 5
    }
    return chunk + String.fromCharCode(rest + 63)
  }
  for (const point of points) {
    const lat = Math.round(point.lat * 1e5)
    const lng = Math.round(point.lng * 1e5)
    output += encode(lat - lastLat) + encode(lng - lastLng)
    lastLat = lat
    lastLng = lng
  }
  return output
}

/** The map picture's URL, or null without a token or stops. Sizes up to 1280 (doubled on retina). */
export function staticMapUrl(points: Array<{ lng: number; lat: number }>, width = 960, height = 540): string | null {
  if (!TOKEN || points.length === 0) return null
  const pins = points.slice(0, 99).map((point, index) => `pin-s-${index + 1}+${PIN}(${point.lng.toFixed(5)},${point.lat.toFixed(5)})`)
  const path = points.length > 1 ? [`path-4+${TRAIL}-0.9(${encodeURIComponent(encodePolyline(points))})`] : []
  const overlay = [...path, ...pins].join(',')
  // One stop has nothing to frame: center on it, close in.
  const view = points.length > 1 ? 'auto' : `${points[0].lng.toFixed(5)},${points[0].lat.toFixed(5)},14`
  const params = new URLSearchParams({ access_token: TOKEN, ...(points.length > 1 ? { padding: '60' } : {}) })
  return `https://api.mapbox.com/styles/v1/${STYLE}/static/${overlay}/${view}/${width}x${height}@2x?${params}`
}

/**
 * A small picture of the country around one stop, with its pin: the player's corner card when the
 * stop has no photos. Zoomed out to a country's scale; rounded so nearby stops share one cached image.
 */
export function countryMapUrl(point: { lng: number; lat: number }, width = 240, height = 180): string | null {
  if (!TOKEN) return null
  const at = `${point.lng.toFixed(2)},${point.lat.toFixed(2)}`
  return `https://api.mapbox.com/styles/v1/${STYLE}/static/pin-s+${PIN}(${at})/${at},3/${width}x${height}@2x?${new URLSearchParams({ access_token: TOKEN, attribution: 'false', logo: 'false' })}`
}
