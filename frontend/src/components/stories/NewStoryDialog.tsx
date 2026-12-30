import { useNavigate } from '@tanstack/react-router'
import { LoaderCircle, Rocket } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MAX_ANSWER_CHARS, draftTitle, sendFeedback, type JobStatus } from '@/lib/assistant'
import { handlePlanLimit } from '@/lib/plan'
import { STORY_TITLE_MAX, useCreateStory, type StoryTrip } from '@/lib/stories'
import { t } from '@/lib/i18n'

const QUESTIONS: { key: keyof StoryTrip; label: string; placeholder: string }[] = [
  {
    key: 'destination',
    label: t('Qual é o destino ou lugar visitado?', 'What is the destination or place you visited?'),
    placeholder: t('Ex.: Salvador, Bahia', 'E.g.: Lisbon, Portugal'),
  },
  {
    key: 'highlight',
    label: t('Qual é a experiência, atração ou atividade principal?', 'What is the main experience, attraction or activity?'),
    placeholder: t('Ex.: o Pelourinho e o pôr do sol na Barra', 'E.g.: Alfama and the sunset at the viewpoint'),
  },
  {
    key: 'special',
    label: t('O que torna esse lugar especial?', 'What makes this place special?'),
    placeholder: t('Ex.: a música na rua', 'E.g.: the music in the streets'),
  },
]

/**
 * Starts a story from three questions about the trip, all required. The assistant names the
 * story from the answers (the destination stands in if it can't), the answers are saved with it as
 * context for every slide, and the editor opens.
 */
export function NewStoryDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Mounted only while open, so each time starts clean. */}
      {open && <NewStoryForm onDone={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function NewStoryForm({ onDone }: { onDone: () => void }) {
  const createStory = useCreateStory()
  const navigate = useNavigate()
  const [trip, setTrip] = useState<StoryTrip>({ destination: '', highlight: '', special: '' })
  const [naming, setNaming] = useState(false)
  const [status, setStatus] = useState<JobStatus>()
  const complete = Object.values(trip).every((answer) => answer.trim())
  const busy = naming || createStory.isPending

  async function start(event: FormEvent) {
    event.preventDefault()
    if (!complete || busy) return
    setStatus(undefined)
    setNaming(true)
    let title: string
    let jobId: string | undefined
    try {
      ;({ value: title, jobId } = await draftTitle(trip, setStatus))
    } catch {
      // The model is busy or down: the story still starts, named after the destination.
      title = trip.destination.trim()
    } finally {
      setNaming(false)
    }
    try {
      const story = await createStory.mutateAsync({ title: title.slice(0, STORY_TITLE_MAX), trip })
      // The story starts with the suggested title; renaming it later is another matter.
      if (jobId) sendFeedback(jobId, 'accepted')
      onDone()
      await navigate({ to: '/historias/$id', params: { id: story.id } })
    } catch (error) {
      if (handlePlanLimit(error)) onDone()
    }
  }

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <form onSubmit={(event) => void start(event)} className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{t('Nova história', 'New story')}</DialogTitle>
          <DialogDescription>
            {t(
              'Conte um pouco da viagem. Essas respostas dão nome à história e ajudam a escrever cada slide.',
              'Tell us a bit about the trip. These answers name the story and help write each slide.',
            )}
          </DialogDescription>
        </DialogHeader>
        {QUESTIONS.map(({ key, label, placeholder }, index) => (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor={`trip-${key}`}>{label}</Label>
              <span className="shrink-0 text-xs text-muted-foreground">{trip[key].length}/{MAX_ANSWER_CHARS}</span>
            </div>
            <Input
              id={`trip-${key}`}
              required
              autoFocus={index === 0}
              value={trip[key]}
              maxLength={MAX_ANSWER_CHARS}
              placeholder={placeholder}
              disabled={busy}
              onChange={(event) => setTrip({ ...trip, [key]: event.target.value })}
            />
          </div>
        ))}
        {createStory.isError && (
          <p role="alert" className="text-sm text-destructive">
            {createStory.error.message}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onDone}>{t('Cancelar', 'Cancel')}</Button>
          <Button type="submit" disabled={!complete || busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Rocket />}
            {naming ? statusLabel(status) : createStory.isPending ? t('Criando…', 'Creating…') : t('Começar história', 'Start story')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function statusLabel(status?: JobStatus) {
  if (status?.status === 'queued' && status.position > 0) return t(`Na fila: posição ${status.position}`, `In line: position ${status.position}`)
  return t('Preparando a aventura…', 'Preparing the adventure…')
}
