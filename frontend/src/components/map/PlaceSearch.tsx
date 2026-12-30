import { useQuery } from '@tanstack/react-query'
import { LoaderCircle, MapPin, Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { MIN_QUERY_CHARS, searchPlaces, type Place } from '@/lib/geocode'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const DEBOUNCE_MS = 500

/**
 * A search field for a city or neighborhood; picking a result calls `onSelect` to move the map.
 * `near` says where the map is looking when it's zoomed in on a city, to find spots around it.
 */
export function PlaceSearch({ onSelect, near, className }: {
  onSelect: (place: Place) => void
  near: () => { lng: number; lat: number } | null
  className?: string
}) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  // One search (and its keystrokes) counts once against the searches allowed a day.
  const [session, setSession] = useState(() => crypto.randomUUID())
  // The picked place's name fills the field; it isn't a new search.
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [text])

  const searchable = query.length >= MIN_QUERY_CHARS && query !== picked
  const places = useQuery({
    queryKey: ['places', query, session],
    queryFn: ({ signal }) => searchPlaces(query, session, near(), signal),
    enabled: searchable,
    staleTime: Infinity,
    retry: (count, error) => !(error instanceof ApiError && error.status === 429) && count < 1,
  })
  const results = searchable ? (places.data ?? []) : []

  function pick(place: Place) {
    onSelect(place)
    setText(place.name)
    setPicked(place.name)
    setOpen(false)
    // Picking ends the search: the next one counts anew.
    setSession(crypto.randomUUID())
  }

  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-label={t('Buscar cidade ou bairro', 'Search for a city or neighborhood')}
        placeholder={t('Buscar cidade ou bairro…', 'Search for a city or neighborhood…')}
        className="h-10 bg-card pr-9 pl-9 shadow-md"
        value={text}
        onChange={(event) => {
          // A cleared field starts a new search.
          if (!event.target.value.trim()) setSession(crypto.randomUUID())
          setPicked(null)
          setText(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') setActive((index) => Math.min(index + 1, results.length - 1))
          else if (event.key === 'ArrowUp') setActive((index) => Math.max(index - 1, 0))
          else if (event.key === 'Escape') setOpen(false)
          else if (event.key === 'Enter' && results[active]) {
            event.preventDefault()
            pick(results[active])
          } else return
          event.preventDefault()
        }}
      />
      {places.isFetching && <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />}
      {open && text.trim().length > 0 && text.trim().length < MIN_QUERY_CHARS && (
        <p className="absolute inset-x-0 top-full z-10 mt-1 rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground shadow-lg">{t(`Digite pelo menos ${MIN_QUERY_CHARS} letras.`, `Type at least ${MIN_QUERY_CHARS} letters.`)}</p>
      )}
      {open && searchable && !places.isFetching && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border bg-card shadow-lg">
          {places.isError && <li className="px-3 py-2 text-sm text-destructive">{places.error.message}</li>}
          {!places.isError && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{t('Nenhum lugar encontrado.', 'No place found.')}</li>}
          {results.map((place, index) => (
            <li
              key={place.id}
              role="option"
              aria-selected={index === active}
              // mousedown, not click: picks before the input's blur closes the list.
              onMouseDown={(event) => {
                event.preventDefault()
                pick(place)
              }}
              onMouseEnter={() => setActive(index)}
              className={cn('flex cursor-pointer items-start gap-2 px-3 py-2 text-sm', index === active && 'bg-muted')}
            >
              <MapPin className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-medium">{place.name}</span>
                {place.description && <span className="block truncate text-xs text-muted-foreground">{place.description}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
