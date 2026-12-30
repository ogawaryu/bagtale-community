import { MapPin } from 'lucide-react'
import { locationParts, type SlideLocation } from '@/lib/location'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/**
 * Where the current stop is, over the top of the map: the country's code in a pixel tag (flags
 * don't show as emoji everywhere) and country › state › city. It changes with each stop, so a
 * story across countries shows each one.
 */
export function PlaceBanner({ location, className }: { location: SlideLocation; className?: string }) {
  const parts = locationParts(location)
  if (parts.length === 0) return null

  return (
    <div
      key={parts.join('|')}
      className={cn(
        'flex max-w-[calc(100%-6rem)] items-center gap-2 border-2 border-stone-900 bg-piper-ivory px-2 py-1 text-stone-900 shadow-[3px_3px_0_0_#1c1917] motion-safe:animate-[place-in_400ms_ease-out]',
        className,
      )}
      aria-label={`${t('Local', 'Place')}: ${parts.join(', ')}`}
    >
      {location.countryCode ? (
        <span className="shrink-0 bg-piper-gold px-1 py-0.5 font-pixel text-[9px] leading-none text-piper-petroleum">{location.countryCode}</span>
      ) : (
        <MapPin className="size-4 shrink-0" aria-hidden />
      )}
      <span className="min-w-0 truncate font-pixel-body text-lg leading-none">
        {parts.map((part, index) => (
          <span key={part}>
            {index > 0 && <span className="px-1 text-stone-500" aria-hidden>›</span>}
            {part}
          </span>
        ))}
      </span>
    </div>
  )
}
