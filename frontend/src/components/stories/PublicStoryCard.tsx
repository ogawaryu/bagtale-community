import { Link } from '@tanstack/react-router'
import { Eye, MapPin } from 'lucide-react'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { coverFor } from '@/lib/covers'
import { normalizeLook } from '@/lib/look'
import { viewsLabel, type CommunityStory } from '@/lib/stories'
import { plural, t } from '@/lib/i18n'

/**
 * A public story in a grid (Comunidade, an adventurer's page): the
 * trip's first photo (a pixel-art scene of Brazil without one), where, the first slide's words and who told
 * it. "Explorar história" opens it in a new tab.
 */
export function PublicStoryCard({ story, showAuthor = true }: { story: CommunityStory; showAuthor?: boolean }) {
  const cover = story.coverPhotos[0]
  const stops = plural(story.slideCount, ['parada', 'stop'], ['paradas', 'stops'])

  return (
    <li className="group flex min-w-0 flex-col border-4 border-foreground bg-card shadow-[6px_6px_0_0_var(--foreground)] transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-[8px_8px_0_0_var(--foreground)]">
      <div className="relative aspect-video overflow-hidden border-b-4 border-foreground bg-piper-mint">
        {cover ? (
          <img src={cover.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <img src={coverFor(story.slug)} alt="" loading="lazy" decoding="async" className="size-full object-cover [image-rendering:pixelated]" />
        )}
        <span className="absolute top-3 right-3 border-2 border-piper-ivory bg-piper-petroleum px-2 py-1 font-pixel text-[8px] text-piper-ivory">
          {stops}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="line-clamp-2 font-pixel text-xs leading-relaxed">{story.title}</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {story.destination && (
            <li className="flex min-w-0 items-center gap-1.5 font-medium text-piper-petroleum">
              <MapPin className="size-4 shrink-0 text-destructive" />
              <span className="truncate">{story.destination}</span>
            </li>
          )}
          <li className="flex items-center gap-1.5 text-muted-foreground">
            <Eye className="size-4" />
            {viewsLabel(story.views)}
          </li>
        </ul>
        {story.excerpt && <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{story.excerpt}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 border-t-2 border-dashed pt-4">
          {showAuthor ? (
            <Link
              to="/p/$slug"
              params={{ slug: story.author.profileSlug }}
              className="flex min-w-0 items-center gap-2 text-sm hover:underline"
            >
              <span className="flex size-9 shrink-0 items-end justify-center overflow-hidden bg-piper-mint/40">
                <PixelCharacter look={normalizeLook(story.author.look)} scale={1.1} />
              </span>
              <span className="truncate">
                {t('por', 'by')} <strong className="font-semibold">{story.author.name}</strong>
              </span>
            </Link>
          ) : (
            <span />
          )}
          <Link
            to="/h/$slug"
            params={{ slug: story.slug }}
            target="_blank"
            className="shrink-0 font-pixel text-[9px] underline-offset-4 hover:underline"
          >
            {t('Explorar história', 'Explore story')} <span aria-hidden>▶</span>
          </Link>
        </div>
      </div>
    </li>
  )
}
