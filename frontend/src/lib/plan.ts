import { queryOptions, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, api } from './api'
import { t } from './i18n'

/** What this installation caps per account (`backend/src/plans/plan.ts`; the `plans` table). */
export type Plan = {
  maxStories: number
  maxSlides: number
  maxSearchesPerDay: number
  maxPhotosPerSlide: number
  /** "Gerar com IA" uses a month; null for no limit. */
  maxAiPerMonth: number | null
  /** Stories show "Feito com Bagtale". */
  branding: boolean
}

export type PlanView = {
  plan: Plan
  usage: { stories: number; searchesToday: number; aiThisMonth: number }
  /** More stories than allowed (the limit was lowered): only deleting is allowed. */
  overLimit: boolean
}

/** The limits and the adventurer's usage. */
export const planQuery = queryOptions({
  queryKey: ['plan'],
  queryFn: () => api<PlanView>('/plan'),
})

/** Checks the limit before creating something: true when there's room, otherwise says why not. */
export function useLimitGuard() {
  const plan = useQuery(planQuery).data?.plan
  return (what: 'stories' | 'slides', count: number) => {
    const limit = what === 'stories' ? plan?.maxStories : plan?.maxSlides
    if (limit === undefined || count < limit) return true
    toast.error(
      what === 'stories'
        ? t(`O limite é de ${limit} histórias por conta.`, `The limit is ${limit} stories per account.`)
        : t(`O limite é de ${limit} slides por história.`, `The limit is ${limit} slides per story.`),
    )
    return false
  }
}

/** Shows the server's reason when a limit refused the request (402); true when it did. */
export function handlePlanLimit(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 402) return false
  toast.error(error.message)
  return true
}
