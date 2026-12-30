import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronDown, LoaderCircle, Pencil, Save, Share2, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import backpack from '@/assets/backpack.png'
import { DialogBox } from '@/components/character/DialogBox'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { PublicStoryCard } from '@/components/stories/PublicStoryCard'
import { ShareItems } from '@/components/stories/ShareItems'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ApiError } from '@/lib/api'
import { draftProfile, useSuggestionFeedback, type JobStatus } from '@/lib/assistant'
import { normalizeLook } from '@/lib/look'
import { PROFILE_BIO_MAX, PROFILE_TITLE_MAX, profileLink, profileQuery, useUpdateProfile, type Profile } from '@/lib/profile'
import { sessionQuery } from '@/lib/session'
import { t } from '@/lib/i18n'

/** An adventurer's page: their public stories, for anyone; its title and description, for them to edit. */
export const Route = createFileRoute('/p/$slug')({ component: ProfilePage })

const defaultTitle = (name: string) => t(`As aventuras de ${name}`, `${name}'s adventures`)

function ProfilePage() {
  const { slug } = Route.useParams()
  const profile = useQuery(profileQuery(slug))
  const signedIn = Boolean(useQuery(sessionQuery).data)
  const [editing, setEditing] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2">
        <Link to={signedIn ? '/' : '/signup'} className="shrink-0" aria-label="Bagtale">
          <img src={backpack} alt="" className="size-8 [image-rendering:pixelated]" />
        </Link>
        <span className="flex-1" />
        {signedIn ? (
          profile.data && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="shrink-0"><Share2 /> {t('Compartilhar', 'Share')} <ChevronDown className="size-3.5" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <ShareItems title={profile.data.title || defaultTitle(profile.data.name)} link={profileLink(slug)} />
              </DropdownMenuContent>
            </DropdownMenu>
          )
        ) : (
          <Button asChild size="sm" className="shrink-0"><Link to="/signup">{t('Criar uma conta', 'Create an account')}</Link></Button>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-6 md:px-8">
        {profile.isPending ? (
          <div className="flex flex-1 items-center justify-center"><LoaderCircle className="size-8 animate-spin" /><span className="sr-only">{t('Carregando página', 'Loading page')}</span></div>
        ) : profile.isError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="font-pixel text-xs leading-relaxed">{profile.error instanceof ApiError && profile.error.status === 404 ? t('Página não encontrada', 'Page not found') : t('Não foi possível abrir a página', "Couldn't open the page")}</p>
            <Button asChild variant="outline"><Link to="/signup">{t('Criar a minha', 'Create mine')}</Link></Button>
          </div>
        ) : (
          <>
            <section className="flex flex-col items-center gap-6 rounded-xl border bg-card p-6 sm:flex-row sm:items-end">
              <PixelCharacter look={normalizeLook(profile.data.look)} scale={5} className="shrink-0" />
              <div className="flex w-full min-w-0 flex-col gap-3">
                {editing ? (
                  <ProfileForm profile={profile.data} onDone={() => setEditing(false)} />
                ) : (
                  <>
                    <div className="flex flex-wrap items-start gap-2">
                      <h1 className="min-w-0 flex-1 font-pixel text-sm leading-relaxed sm:text-base">{profile.data.title || defaultTitle(profile.data.name)}</h1>
                      {profile.data.isOwner && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> {t('Editar página', 'Edit page')}</Button>}
                    </div>
                    <DialogBox speaker={profile.data.name} className="w-full">
                      {profile.data.bio ||
                        (profile.data.isOwner
                          ? t('Conte quem você é e que tipo de viagem gosta de fazer. Clique em "Editar página".', 'Tell who you are and what kind of trips you like. Click "Edit page".')
                          : t('Um viajante do Bagtale.', 'A Bagtale traveler.'))}
                    </DialogBox>
                  </>
                )}
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <h2 className="font-pixel text-xs leading-relaxed">
                {t('Histórias públicas', 'Public stories')} <span className="text-muted-foreground">({profile.data.stories.length})</span>
              </h2>
              {profile.data.stories.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {profile.data.isOwner
                    ? t(
                        'Você ainda não publicou nenhuma história para todos. As que forem públicas aparecem aqui.',
                        "You haven't published any story for everyone yet. Public ones show up here.",
                      )
                    : t('Nenhuma história pública por enquanto.', 'No public stories yet.')}
                </p>
              ) : (
                <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                  {profile.data.stories.map((story) => (
                    <PublicStoryCard key={story.slug} story={story} showAuthor={false} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function ProfileForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const update = useUpdateProfile(profile.slug)
  const [title, setTitle] = useState(profile.title ?? '')
  const [bio, setBio] = useState(profile.bio ?? '')
  const [drafting, setDrafting] = useState(false)
  const [status, setStatus] = useState<JobStatus>()
  const feedback = useSuggestionFeedback<{ title: string; bio: string }>()

  async function generate() {
    setDrafting(true)
    setStatus(undefined)
    try {
      const { value, jobId } = await draftProfile(setStatus)
      const draft = { title: value.title.slice(0, PROFILE_TITLE_MAX), bio: value.bio.slice(0, PROFILE_BIO_MAX) }
      feedback.track({ value: draft, jobId })
      setTitle(draft.title)
      setBio(draft.bio)
      toast.success(t('Sugestão pronta. Revise e salve.', 'Suggestion ready. Review it and save.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('O assistente não respondeu. Tente de novo.', "The assistant didn't answer. Try again."))
    } finally {
      setDrafting(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await update.mutateAsync({ title, bio })
      feedback.settle({ title, bio })
      toast.success(t('Página salva.', 'Page saved.'))
      onDone()
    } catch { /* rendered below */ }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        {/* "Gerar com IA" fills both fields; it sits above the title's count. */}
        <div className="flex justify-end">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button type="button" variant="outline" size="icon-sm" aria-label={t('Gerar com IA', 'Write with AI')} disabled={drafting} onClick={() => void generate()}>
                  {drafting ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">{drafting ? draftLabel(status) : t('Gerar título e descrição com IA', 'Write title and description with AI')}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="profile-title">{t('Título', 'Title')}</Label>
          <span className="text-xs text-muted-foreground">{title.length}/{PROFILE_TITLE_MAX}</span>
        </div>
        <Input id="profile-title" autoFocus disabled={drafting} value={title} maxLength={PROFILE_TITLE_MAX} placeholder={defaultTitle(profile.name)} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="profile-bio">{t('Descrição', 'Description')}</Label>
          <span className="text-xs text-muted-foreground">{bio.length}/{PROFILE_BIO_MAX}</span>
        </div>
        <Textarea id="profile-bio" className="min-h-24" disabled={drafting} value={bio} maxLength={PROFILE_BIO_MAX} placeholder={t('Ex.: Mochileira, apaixonada por trilhas e comida de rua.', 'E.g.: Backpacker who loves trails and street food.')} onChange={(event) => setBio(event.target.value)} />
      </div>
      {update.isError && <p role="alert" className="text-sm text-destructive">{update.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={update.isPending} onClick={onDone}>{t('Cancelar', 'Cancel')}</Button>
        <Button type="submit" disabled={update.isPending}><Save /> {update.isPending ? t('Salvando…', 'Saving…') : t('Salvar', 'Save')}</Button>
      </div>
    </form>
  )
}

function draftLabel(status?: JobStatus) {
  if (status?.status === 'queued' && status.position > 0) return t(`Na fila: posição ${status.position}`, `In line: position ${status.position}`)
  return t('Escrevendo…', 'Writing…')
}
