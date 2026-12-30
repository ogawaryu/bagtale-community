import { Check, ChevronDown, Music, Play, Square, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AdventureTheme, MUSIC_LABELS, MUSIC_THEMES, type MusicTheme } from '@/lib/chiptune'
import { useSetMusic, type Story } from '@/lib/stories'
import { t } from '@/lib/i18n'

/** The story's theme in the player. Each can be heard here before choosing. */
export function MusicMenu({ story, disabled }: { story: Story; disabled: boolean }) {
  const setMusic = useSetMusic(story.id)
  const player = useRef<AdventureTheme | null>(null)
  const [playing, setPlaying] = useState<MusicTheme | null>(null)

  const stop = () => {
    player.current?.stop()
    player.current = null
    setPlaying(null)
  }
  useEffect(() => () => player.current?.stop(), [])

  function listen(theme: MusicTheme) {
    const again = playing === theme
    stop()
    if (again) return
    player.current = new AdventureTheme(theme)
    void player.current.start()
    setPlaying(theme)
  }

  function choose(theme: MusicTheme) {
    if (theme === story.music) return
    setMusic.mutate(theme, {
      onSuccess: () => toast.success(`${t('Trilha', 'Soundtrack')}: ${MUSIC_LABELS[theme]}.`),
      onError: (error) => {
        toast.error(error instanceof Error ? error.message : t('Não foi possível trocar a trilha.', "Couldn't change the soundtrack."))
      },
    })
  }

  return (
    <DropdownMenu onOpenChange={(open) => !open && stop()}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="lg" className="px-3 font-medium" disabled={disabled}>
          {story.music === 'none' ? <VolumeX /> : <Music />} <span>{MUSIC_LABELS[story.music]}</span> <ChevronDown className="size-3.5 max-sm:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{t('Trilha da história', 'Story soundtrack')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MUSIC_THEMES.map((theme) => (
          <div key={theme} className="flex items-center gap-1">
            <DropdownMenuItem className="flex-1" onSelect={() => choose(theme)}>
              {theme === story.music ? <Check /> : <span className="size-4" />}
              {MUSIC_LABELS[theme]}
            </DropdownMenuItem>
            {theme === 'none' ? (
              <span className="size-7" />
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${playing === theme ? t('Parar', 'Stop') : t('Ouvir', 'Play')} ${MUSIC_LABELS[theme]}`}
                onClick={() => listen(theme)}
              >
                {playing === theme ? <Square /> : <Play />}
              </Button>
            )}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
