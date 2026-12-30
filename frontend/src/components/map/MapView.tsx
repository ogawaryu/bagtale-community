import mapboxgl from 'mapbox-gl'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN

const LONG_PRESS_MS = 550

type LngLat = { lng: number; lat: number }

/**
 * A Mapbox map with the story's numbered points and the trail between them. Dragging moves the
 * map; a right click (or a long press on touch screens) calls `onContextMenu` with the place and
 * where on the map it was, so the caller can offer actions there.
 */
export function MapView({
  center = [-46.63, -23.55],
  zoom = 3,
  className,
  points = [],
  selectedId,
  interactive = false,
  onMapClick,
  onPointMove,
  onPointSelect,
  onContextMenu,
  onMoveStart,
  onReady,
}: {
  center?: [number, number]
  zoom?: number
  className?: string
  points?: Array<{ id: string; lng: number; lat: number }>
  selectedId?: string
  interactive?: boolean
  onMapClick?: (point: LngLat) => void
  onPointMove?: (id: string, point: LngLat) => void
  onPointSelect?: (id: string) => void
  onContextMenu?: (point: LngLat, pixel: { x: number; y: number }) => void
  onMoveStart?: () => void
  /** The map once it exists, to move it from outside (search, focusing a slide). */
  onReady?: (map: mapboxgl.Map) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const handlersRef = useRef({ onMapClick, onPointMove, onPointSelect, onContextMenu, onMoveStart, onReady })
  handlersRef.current = { onMapClick, onPointMove, onPointSelect, onContextMenu, onMoveStart, onReady }

  useEffect(() => {
    if (!TOKEN || !container.current) return
    const map = new mapboxgl.Map({
      accessToken: TOKEN,
      container: container.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center,
      zoom,
      // The right button opens the context menu instead of rotating the map.
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.touchZoomRotate.disableRotation()
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('click', (event) => {
      handlersRef.current.onMapClick?.({ lng: event.lngLat.lng, lat: event.lngLat.lat })
    })
    map.on('contextmenu', (event) => {
      event.preventDefault()
      handlersRef.current.onContextMenu?.({ lng: event.lngLat.lng, lat: event.lngLat.lat }, { x: event.point.x, y: event.point.y })
    })
    map.on('movestart', () => handlersRef.current.onMoveStart?.())
    // Touch screens have no right click: a long press without moving stands for it.
    let pressTimer: ReturnType<typeof setTimeout> | undefined
    const cancelPress = () => clearTimeout(pressTimer)
    map.on('touchstart', (event) => {
      cancelPress()
      if (event.originalEvent.touches.length !== 1) return
      const { lngLat, point } = event
      pressTimer = setTimeout(() => handlersRef.current.onContextMenu?.({ lng: lngLat.lng, lat: lngLat.lat }, { x: point.x, y: point.y }), LONG_PRESS_MS)
    })
    map.on('touchend', cancelPress)
    map.on('touchcancel', cancelPress)
    map.on('touchmove', cancelPress)
    handlersRef.current.onReady?.(map)
    return () => {
      cancelPress()
      mapRef.current = null
      map.remove()
    }
    // The map is created once; moving it comes with the story editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = points.map((point, index) => {
      const element = document.createElement('button')
      element.type = 'button'
      element.className = `flex size-8 items-center justify-center rounded-full border-2 border-white font-pixel text-[10px] text-white shadow-md ${point.id === selectedId ? 'bg-primary ring-4 ring-highlight/60' : 'bg-secondary'}`
      element.textContent = String(index + 1)
      element.setAttribute('aria-label', `${t('Selecionar slide', 'Select slide')} ${index + 1}`)
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        handlersRef.current.onPointSelect?.(point.id)
      })
      const marker = new mapboxgl.Marker({ element, draggable: interactive })
        .setLngLat([point.lng, point.lat])
        .addTo(map)
      marker.on('dragend', () => {
        const position = marker.getLngLat()
        handlersRef.current.onPointMove?.(point.id, { lng: position.lng, lat: position.lat })
      })
      return marker
    })

    const updateTrail = () => {
      const data: mapboxgl.GeoJSONSourceSpecification['data'] = {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: points.map(({ lng, lat }) => [lng, lat]) },
      }
      const source = map.getSource('story-trail') as mapboxgl.GeoJSONSource | undefined
      if (source) source.setData(data)
      else if (map.isStyleLoaded()) {
        map.addSource('story-trail', { type: 'geojson', data })
        map.addLayer({
          id: 'story-trail',
          type: 'line',
          source: 'story-trail',
          paint: { 'line-color': '#F2A900', 'line-width': 4, 'line-dasharray': [1.5, 1.5] },
        })
      }
    }
    if (map.isStyleLoaded()) updateTrail()
    else map.once('load', updateTrail)
    return () => markersRef.current.forEach((marker) => marker.remove())
  }, [interactive, points, selectedId])

  if (!TOKEN)
    return (
      <div className={cn('flex items-center justify-center bg-surface-muted p-4 text-center text-sm text-muted-foreground', className)}>
        {t('Defina VITE_MAPBOX_TOKEN no .env para ver o mapa.', 'Set VITE_MAPBOX_TOKEN in .env to see the map.')}
      </div>
    )
  return <div ref={container} className={cn('h-full w-full', className)} />
}
