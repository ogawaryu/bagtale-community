import { useEffect, useRef } from 'react'
import { api } from './api'

// What the story assistant accepts. Mirrors backend/src/assistant/assistant.dto.ts.
export const MAX_TITLE_CHARS = 80
export const MAX_PLACE_CHARS = 80
export const MAX_ANSWER_CHARS = 100
export const MAX_SLIDE_ANSWER_CHARS = 120
export const MAX_PREVIOUS_CHARS = 400

export type SlideDraftAnswers = { experience: string; special: string }
export type SlideDraftInput = {
  title: string
  place?: string
  answers: SlideDraftAnswers
  previous?: string
  /** The story's trip answers, as context. */
  trip?: TitleDraftAnswers
}

/** Where a job stands in the assistant's queue. */
export type JobStatus =
  | { status: 'queued'; position: number }
  | { status: 'running' }
  | { status: 'done'; result: unknown }
  | { status: 'failed'; error: string }

const POLL_MS = 1500

/** What the adventurer tells about the trip for a story title suggestion. */
export type TitleDraftAnswers = { destination: string; highlight: string; special: string }

/** A suggestion and the job that made it, to record what the adventurer did with it. */
export type Suggestion<T> = { value: T; jobId: string }

/** Asks the assistant for a slide's text and waits for it in the queue. */
export async function draftSlide(input: SlideDraftInput, onStatus?: (status: JobStatus) => void): Promise<Suggestion<string>> {
  const { result, jobId } = await runJob<{ text: string }>('/assistant/slide', input, onStatus)
  return { value: result.text, jobId }
}

/** Asks the assistant for a story title and waits for it in the queue. */
export async function draftTitle(answers: TitleDraftAnswers, onStatus?: (status: JobStatus) => void): Promise<Suggestion<string>> {
  const { result, jobId } = await runJob<{ text: string }>('/assistant/title', { answers }, onStatus)
  return { value: result.text, jobId }
}

/** Asks the assistant for the adventurer's page title and description, from their stories. */
export async function draftProfile(onStatus?: (status: JobStatus) => void): Promise<Suggestion<{ title: string; bio: string }>> {
  const { result, jobId } = await runJob<{ title: string; bio: string }>('/assistant/profile', undefined, onStatus)
  return { value: result, jobId }
}

/** What the adventurer did with a suggestion. Mirrors backend/src/assistant/assistant.constants.ts. */
export type SuggestionOutcome = 'accepted' | 'edited' | 'discarded'

/** Records what became of a suggestion; it never gets in the adventurer's way. */
export function sendFeedback(jobId: string, outcome: SuggestionOutcome): void {
  api(`/assistant/jobs/${jobId}/feedback`, { method: 'POST', body: { outcome } }).catch(() => {})
}

/**
 * Follows the latest suggestion of a form: `settle` when it's saved (accepted when it's saved as it
 * came, edited otherwise), discarded when another one replaces it or the form goes without saving.
 */
export function useSuggestionFeedback<T>() {
  const pending = useRef<Suggestion<T>>(undefined)

  function discard() {
    if (pending.current) sendFeedback(pending.current.jobId, 'discarded')
    pending.current = undefined
  }

  useEffect(() => () => discard(), [])

  return {
    track(suggestion: Suggestion<T>) {
      discard()
      pending.current = suggestion
    },
    settle(saved: T) {
      if (!pending.current) return
      const same = JSON.stringify(saved) === JSON.stringify(pending.current.value)
      sendFeedback(pending.current.jobId, same ? 'accepted' : 'edited')
      pending.current = undefined
    },
  }
}

/** Queues a call to the assistant, then polls it until the model answers. */
async function runJob<T>(path: string, body: unknown, onStatus?: (status: JobStatus) => void): Promise<{ result: T; jobId: string }> {
  const { jobId } = await api<{ jobId: string }>(path, { method: 'POST', body })

  for (;;) {
    const status = await api<JobStatus>(`/assistant/jobs/${jobId}`)
    onStatus?.(status)
    if (status.status === 'done') return { result: status.result as T, jobId }
    if (status.status === 'failed') throw new Error(status.error)
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}
