import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Rocket, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DialogBox } from '@/components/character/DialogBox'
import { AiIcon } from '@/components/help/AiIcon'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { sessionQuery, type Session } from '@/lib/session'
import { cn } from '@/lib/utils'
import { useOnboardingStore } from '@/store/onboarding'
import { isEnglish, t } from '@/lib/i18n'

/**
 * Each step points at a part of the screen, marked `data-tour="<name>"`: the first of its targets
 * found on the current page is spotlit; with none (another page), the step shows in the middle.
 */
type Step = { title: string; text: ReactNode; targets: string[] }

const STEPS: Step[] = [
  {
    title: t('Bem-vindo à aventura!', 'Welcome to the adventure!'),
    text: t(
      'Aqui suas viagens viram uma história de RPG: eu caminho pelo mapa de parada em parada e conto o que vivemos em cada uma.',
      'Here your trips become an RPG story: I walk the map from stop to stop and tell what we lived at each one.',
    ),
    targets: [],
  },
  {
    title: t('Comece uma história', 'Start a story'),
    text: t(
      'Clique em "Nova história" e responda três perguntas: o destino, a experiência principal e o que torna o lugar especial. O título sai daí.',
      'Click "New story" and answer three questions: the destination, the main experience and what makes the place special. The title comes from them.',
    ),
    targets: ['new-story'],
  },
  {
    title: t('Marque as paradas', 'Mark the stops'),
    text: t(
      'Dentro da história, busque a cidade e clique em "+ Slide": a parada nasce no centro do mapa. Para o lugar exato, use o botão direito (no celular, toque e segure).',
      'Inside the story, search for the city and click "+ Slide": the stop appears at the center of the map. For the exact spot, right-click (on a phone, tap and hold).',
    ),
    targets: ['map', 'stories'],
  },
  {
    title: t('Conte o que viveu', 'Tell what you lived'),
    text: isEnglish ? (
      <>
        Each stop becomes a slide with a short text. Wherever <AiIcon /> shows, the AI helps: click it, answer two questions
        and it writes for you. Drag the slides to change the order.
      </>
    ) : (
      <>
        Cada parada vira um slide com um texto curto. Onde aparecer <AiIcon />, a IA ajuda: clique, responda duas
        perguntas e ela escreve para você. Arraste os slides para mudar a ordem.
      </>
    ),
    targets: ['slides', 'stories'],
  },
  {
    title: t('Publique e compartilhe', 'Publish and share'),
    text: t(
      'No Publicar, escolha quem vê (só quem tem conta ou todo mundo) e mande o link. As públicas aparecem na Comunidade e na sua página.',
      'In Publish, choose who sees it (signed-in people only or everyone) and send the link. Public ones show up in the Community and on your page.',
    ),
    targets: ['publish', 'community'],
  },
]

const PAD = 8
const CARD_WIDTH = 380

type Box = { top: number; left: number; width: number; height: number }

function findTarget(step: Step): HTMLElement | null {
  for (const name of step.targets) {
    const element = document.querySelector<HTMLElement>(`[data-tour="${name}"]`)
    if (element && element.getClientRects().length > 0) return element
  }
  return null
}

/**
 * "Como usar": five steps told by the adventurer's own character, each spotlighting the part of
 * the screen it talks about. Opens by itself the first time (until `user.onboarded`), and again
 * from Ajuda › Como usar. Closing or finishing marks it seen.
 */
export function OnboardingDialog() {
  const open = useOnboardingStore((state) => state.open)
  const show = useOnboardingStore((state) => state.show)
  const close = useOnboardingStore((state) => state.close)
  const user = useQuery(sessionQuery).data?.user
  const queryClient = useQueryClient()
  const markSeen = useMutation({
    mutationFn: () => api<Session>('/auth/onboarded', { method: 'POST' }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
  const [step, setStep] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  // The card's real height (it changes with each step's text), to keep it on the screen.
  const [cardHeight, setCardHeight] = useState(0)
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const observer = new ResizeObserver(() => setCardHeight(card.offsetHeight))
    observer.observe(card)
    return () => observer.disconnect()
  }, [open])
  const current = STEPS[step]
  const last = step === STEPS.length - 1

  // The first access opens the tour once.
  const needsTour = user ? !user.onboarded : false
  useEffect(() => {
    if (needsTour) show()
  }, [needsTour, show])

  const finish = useCallback(() => {
    close()
    setStep(0)
    if (user && !user.onboarded && !markSeen.isPending) markSeen.mutate()
  }, [close, markSeen, user])

  // Follows the spotlit element as the page scrolls or resizes.
  const measure = useCallback(() => {
    const target = findTarget(current)
    if (!target) return setBox(null)
    const rect = target.getBoundingClientRect()
    setBox({ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 })
  }, [current])

  useLayoutEffect(() => {
    if (!open) return
    findTarget(current)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    // Once the scroll has settled, and on every later move.
    const frame = requestAnimationFrame(measure)
    const timer = setTimeout(measure, 350)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, current, measure])

  useEffect(() => {
    if (!open) return
    cardRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
      else if (event.key === 'ArrowRight' && !last) setStep((value) => value + 1)
      else if (event.key === 'ArrowLeft' && step > 0) setStep((value) => value - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, finish, last, step])

  if (!user || !open) return null

  // The card goes below the spotlight, or above it; when neither fits (a big map), over the
  // spotlight's bottom. Always inside the screen. Centered when nothing is spotlit.
  const margin = 16
  const width = Math.min(CARD_WIDTH, window.innerWidth - margin * 2)
  let cardStyle: React.CSSProperties = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width }
  if (box) {
    const height = cardHeight || 260
    const below = box.top + box.height + 12
    const above = box.top - 12 - height
    const top =
      below + height <= window.innerHeight - margin
        ? below
        : above >= margin
          ? above
          : Math.min(window.innerHeight - margin - height, Math.max(margin, box.top + box.height - height - margin))
    const left = Math.min(Math.max(margin, box.left + box.width / 2 - width / 2), window.innerWidth - width - margin)
    cardStyle = { top: Math.max(margin, top), left, width }
  }

  return createPortal(
    <div className="fixed inset-0 z-50" aria-live="polite">
      {/* The dim layer with a hole over the spotlit part (clicks outside don't reach the page). */}
      {box ? (
        <div
          className="pointer-events-none fixed rounded-xl ring-4 ring-piper-gold transition-all duration-300 motion-reduce:transition-none"
          style={{ ...box, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.6)' }}
          aria-hidden
        />
      ) : (
        <div className="fixed inset-0 bg-black/60" aria-hidden />
      )}
      <div className="fixed inset-0" onClick={finish} aria-hidden />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${current.title} (${t('passo', 'step')} ${step + 1} ${t('de', 'of')} ${STEPS.length})`}
        tabIndex={-1}
        className="fixed flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto rounded-xl border bg-card p-4 shadow-2xl outline-none"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-pixel text-[11px] leading-relaxed">{current.title}</h2>
          <button type="button" aria-label={t('Fechar o guia', 'Close the guide')} className="-m-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={finish}>
            <X className="size-4" />
          </button>
        </div>
        <div className="flex items-end gap-3">
          <PixelCharacter look={user.look} step={step % 2 === 0 ? 0 : 1} scale={2.5} className="shrink-0" />
          <DialogBox speaker={user.name} className="w-full">
            <span className="text-lg leading-5">{current.text}</span>
          </DialogBox>
        </div>
        <div className="flex items-center justify-between gap-2">
          {step === 0 ? (
            <Button size="sm" variant="ghost" onClick={finish}>{t('Pular', 'Skip')}</Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setStep(step - 1)}><ChevronLeft /> {t('Anterior', 'Back')}</Button>
          )}
          <div className="flex items-center gap-1.5" aria-hidden>
            {STEPS.map((item, index) => (
              <span key={item.title} className={cn('h-2 rounded-full transition-all', index === step ? 'w-5 bg-piper-gold' : 'w-2 bg-border')} />
            ))}
          </div>
          {last ? (
            <Button size="sm" onClick={finish}><Rocket /> {t('Começar', 'Start')}</Button>
          ) : (
            <Button size="sm" onClick={() => setStep(step + 1)}>{t('Próximo', 'Next')} <ChevronRight /></Button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
