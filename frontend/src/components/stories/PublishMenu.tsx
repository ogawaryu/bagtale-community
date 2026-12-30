import { Link } from '@tanstack/react-router'
import { Check, ChevronDown, Eye, FilePen, Globe, Send, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { handlePlanLimit } from '@/lib/plan'
import { copyLink } from '@/lib/share'
import { ShareItems } from './ShareItems'
import { storyLink, usePublishStory, useUnpublishStory, type Story, type Visibility } from '@/lib/stories'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

const OPTIONS: { visibility: Visibility; label: string; hint: string; icon: typeof Globe }[] = [
  { visibility: 'private', label: t('Rascunho', 'Draft'), hint: t('Só você vê; o link não abre', "Only you see it; the link doesn't open"), icon: FilePen },
  {
    visibility: 'friends',
    label: t('Só quem tem conta', 'Signed-in only'),
    hint: t('Abre para quem entrar no Bagtale; não aparece na Comunidade', "Opens for anyone signed in to Bagtale; doesn't show in the Community"),
    icon: Users,
  },
  {
    visibility: 'public',
    label: t('Pública', 'Public'),
    hint: t('Qualquer pessoa com o link; aparece na Comunidade', 'Anyone with the link; shows in the Community'),
    icon: Globe,
  },
]

/**
 * The editor's green "Publicar": publish for friends (signed in) or for anyone, switch between
 * them, share the link, or take it back to a draft. The link (slug) never changes.
 */
export function PublishMenu({ story }: { story: Story }) {
  const publish = usePublishStory(story.id)
  const unpublish = useUnpublishStory(story.id)
  const published = story.visibility !== 'private' && story.slug ? story.visibility : null
  const link = story.slug ? storyLink(story.slug) : ''
  const untold = story.slides.filter((slide) => !slide.text.trim()).length

  /** Why the story can't be published yet, if it can't. */
  function blocker() {
    if (story.locked) return t('Esta história excede o seu plano: não dá para publicar.', "This story exceeds your plan: it can't be published.")
    if (story.slides.length === 0) return t('Adicione pelo menos um slide antes de publicar.', 'Add at least one slide before publishing.')
    if (untold > 0)
      return t(
        `Escreva o texto de ${untold === 1 ? '1 slide que ainda está vazio' : `${untold} slides que ainda estão vazios`} antes de publicar.`,
        `Write the text of ${untold === 1 ? '1 slide that is still empty' : `${untold} slides that are still empty`} before publishing.`,
      )
    return null
  }

  function choose(visibility: Visibility) {
    if (visibility === (published ?? 'private')) return
    if (visibility === 'private') return makePrivate()
    const reason = blocker()
    if (reason) return void toast.warning(reason)
    publish.mutate(visibility, {
      onSuccess: ({ slug }) =>
        toast.success(visibility === 'public' ? t('História publicada para todos.', 'Story published for everyone.') : t('História publicada para quem tem conta.', 'Story published for signed-in people.'), {
          action: { label: t('Copiar link', 'Copy link'), onClick: () => void copyLink(storyLink(slug)) },
        }),
      onError: (error) => {
        if (!handlePlanLimit(error)) toast.error(error.message)
      },
    })
  }

  function makePrivate() {
    unpublish.mutate(undefined, {
      onSuccess: () => toast.success(t('A história voltou a ser rascunho: o link deixou de abrir.', 'The story is a draft again: the link no longer opens.')),
      onError: (error) => toast.error(error.message),
    })
  }

  const busy = publish.isPending || unpublish.isPending
  const current = published ? OPTIONS.find((option) => option.visibility === published) : undefined
  const selected: Visibility = published ?? 'private'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-tour="publish"
        disabled={busy}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-sm font-medium text-white shadow-xs hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:outline-none disabled:opacity-60 data-[state=open]:bg-emerald-700"
      >
        {current ? <current.icon className="size-4" /> : <Send className="size-4" />}
        {busy ? t('Salvando…', 'Saving…') : current ? current.label : t('Publicar', 'Publish')}
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {/* In a new tab: the public link once published, as others see it; a draft has only the preview. */}
        <DropdownMenuItem asChild disabled={story.slides.length === 0}>
          {published ? (
            <a href={link} target="_blank" rel="noreferrer">
              <Eye /> {t('Visualizar história', 'Preview story')}
            </a>
          ) : (
            <Link to="/historias/$id/assistir" params={{ id: story.id }} target="_blank">
              <Eye /> {t('Visualizar história', 'Preview story')} <span className="ml-auto text-xs text-muted-foreground">{t('prévia', 'preview')}</span>
            </Link>
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('Quem pode ver', 'Who can see it')}</DropdownMenuLabel>
        {OPTIONS.map(({ visibility, label, hint, icon: Icon }) => (
          <DropdownMenuItem key={visibility} onSelect={() => choose(visibility)} className="items-start">
            <Icon className="mt-0.5" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{label}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </span>
            <Check className={cn('mt-0.5 text-emerald-600', visibility !== selected && 'invisible')} />
          </DropdownMenuItem>
        ))}
        {published && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t('Compartilhar', 'Share')}</DropdownMenuLabel>
            <ShareItems title={story.title} link={link} />
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
