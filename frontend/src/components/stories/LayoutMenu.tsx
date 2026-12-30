import { Check, ChevronDown, Columns2, Map as MapIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { LAYOUT_LABELS, LAYOUTS, useSetLayout, type Story, type StoryLayout } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const ICONS: Record<StoryLayout, typeof MapIcon> = { explore: MapIcon, split: Columns2 }

/** A tiny drawing of each layout: the map in green, the dialog or the side panel in petroleum. */
function Thumbnail({ layout }: { layout: StoryLayout }) {
  return (
    <span className="relative flex h-10 w-16 shrink-0 overflow-hidden rounded-sm border border-stone-900 bg-[#9cc48a]" aria-hidden>
      {layout === 'explore' ? (
        <span className="absolute inset-x-1.5 bottom-1 h-2.5 rounded-[1px] bg-piper-petroleum" />
      ) : (
        <span className="ml-auto h-full w-1/2 bg-piper-petroleum p-1">
          <span className="block h-1 w-4/5 bg-piper-gold" />
          <span className="mt-1 block h-0.5 w-full bg-piper-ivory/70" />
          <span className="mt-0.5 block h-0.5 w-3/4 bg-piper-ivory/70" />
          <span className="mt-1 block h-2.5 w-full bg-piper-ivory/40" />
        </span>
      )}
      <span className="absolute top-1/2 left-1/4 size-1.5 -translate-1/2 rounded-full bg-stone-900" />
    </span>
  )
}

/** "Visualização": how the player shows the story to whoever watches it. */
export function LayoutMenu({ story, disabled }: { story: Story; disabled: boolean }) {
  const setLayout = useSetLayout(story.id)
  const Icon = ICONS[story.layout]

  function choose(layout: StoryLayout) {
    if (layout === story.layout) return
    setLayout.mutate(layout, {
      onSuccess: () => toast.success(`${t('Visualização', 'Layout')}: ${LAYOUT_LABELS[layout].name}.`),
      onError: (error) => toast.error(error instanceof Error ? error.message : t('Não foi possível trocar a visualização.', "Couldn't change the layout.")),
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="lg" className="px-3 font-medium" disabled={disabled}>
          <Icon /> <span>{LAYOUT_LABELS[story.layout].name}</span> <ChevronDown className="size-3.5 max-sm:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{t('Visualização da história', 'Story layout')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LAYOUTS.map((layout) => (
          <DropdownMenuItem key={layout} onSelect={() => choose(layout)} className={cn('items-start gap-3 py-2', layout === story.layout && 'bg-muted')}>
            <Thumbnail layout={layout} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 font-medium">
                {LAYOUT_LABELS[layout].name}
                {layout === story.layout && <Check className="size-3.5 text-emerald-600" />}
              </span>
              <span className="text-xs text-muted-foreground">{LAYOUT_LABELS[layout].hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
