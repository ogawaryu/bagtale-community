import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import type { MusicTheme } from './chiptune'
import type { Look } from './look'
import { plural, t } from './i18n'

export const STORY_TITLE_MAX = 80
export const SLIDE_TITLE_MAX = 80
export const SLIDE_PLACE_MAX = 80
export const SLIDE_TEXT_MAX = 300
export const SLIDE_ANSWER_MAX = 120

/** What the slide's "Gerar com IA" asked: the experience at that point and what makes it special. */
export type SlideAnswers = {
  experience: string
  special: string
}

/** A slide's photo: 640×480 WebP (framed in the app, compressed by the backend). */
export type SlidePhoto = { id: string; url: string; width: number; height: number }

/** At most this many photos per slide. Mirrors backend/src/storage/photo.ts. */
export const PHOTOS_PER_SLIDE = 3

export type Slide = {
  id: string
  storyId: string
  position: number
  title: string
  place: string | null
  lng: number
  lat: number
  text: string
  answers: SlideAnswers
  photos: SlidePhoto[]
  /** Where it is (looked up by the backend); null until then. */
  country: string | null
  countryCode: string | null
  region: string | null
  city: string | null
  createdAt: string
}

/** The three answers about the trip a story starts from (null for older stories). */
export type StoryTrip = {
  destination: string
  highlight: string
  special: string
}

/** private: only the author; friends: anyone signed in with the link; public: anyone with it. */
export type Visibility = 'private' | 'friends' | 'public'
export type Published = Exclude<Visibility, 'private'>

/** How the app names each visibility. */
export const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: t('Rascunho', 'Draft'),
  friends: t('Só quem tem conta', 'Signed-in only'),
  public: t('Pública', 'Public'),
}

export type StoryListItem = {
  id: string
  userId: string
  title: string
  slug: string | null
  visibility: Visibility
  trip: StoryTrip | null
  /** People who watched it (each once; the author doesn't count). */
  views: number
  /** The player's theme (`lib/chiptune.ts`). */
  music: MusicTheme
  /** How the player shows it ("Visualização"). */
  layout: StoryLayout
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  slideCount: number
  /** Its first photos (up to 4), for the card. */
  coverPhotos: SlidePhoto[]
  firstPoint: { lng: number; lat: number } | null
  locked: boolean
}

export type Story = Omit<StoryListItem, 'slideCount' | 'firstPoint' | 'coverPhotos'> & {
  slides: Slide[]
}

export type SlideInput = {
  title: string
  place?: string
  lng: number
  lat: number
  text: string
  answers: SlideAnswers
}

export const storiesQuery = queryOptions({
  queryKey: ['stories'],
  queryFn: () => api<StoryListItem[]>('/stories'),
})

export const storyQuery = (id: string) =>
  queryOptions({
    queryKey: ['stories', id],
    queryFn: () => api<Story>(`/stories/${id}`),
  })

function useStoryMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  storyId?: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['stories'] })
      await queryClient.invalidateQueries({ queryKey: ['plan'] })
      if (storyId) await queryClient.invalidateQueries({ queryKey: ['stories', storyId] })
    },
  })
}

export function useCreateStory() {
  return useStoryMutation((body: { title: string; trip: StoryTrip }) =>
    api<Story>('/stories', { method: 'POST', body }),
  )
}

export function useDeleteStory() {
  return useStoryMutation((id: string) => api<void>(`/stories/${id}`, { method: 'DELETE' }))
}

export function useUpdateStory(id: string) {
  return useStoryMutation(
    (title: string) => api<Story>(`/stories/${id}`, { method: 'PATCH', body: { title } }),
    id,
  )
}

export function useCreateSlide(storyId: string) {
  return useStoryMutation(
    (body: SlideInput) => api<Story>(`/stories/${storyId}/slides`, { method: 'POST', body }),
    storyId,
  )
}

export function useUpdateSlide(storyId: string) {
  return useStoryMutation(
    ({ id, body }: { id: string; body: SlideInput }) =>
      api<Story>(`/stories/${storyId}/slides/${id}`, { method: 'PATCH', body }),
    storyId,
  )
}

export function useDeleteSlide(storyId: string) {
  return useStoryMutation(
    (id: string) => api<Story>(`/stories/${storyId}/slides/${id}`, { method: 'DELETE' }),
    storyId,
  )
}

export function useAddPhoto(storyId: string, slideId: string) {
  return useStoryMutation(async (file: Blob) => {
    const body = new FormData()
    body.append('photo', file, 'foto')
    return api<Story>(`/stories/${storyId}/slides/${slideId}/photos`, { method: 'POST', body })
  }, storyId)
}

export function useRemovePhoto(storyId: string, slideId: string) {
  return useStoryMutation(
    (photoId: string) => api<Story>(`/stories/${storyId}/slides/${slideId}/photos/${photoId}`, { method: 'DELETE' }),
    storyId,
  )
}

export function useOrderSlides(storyId: string) {
  return useStoryMutation(
    (ids: string[]) => api<Story>(`/stories/${storyId}/slides/order`, { method: 'PUT', body: { ids } }),
    storyId,
  )
}

export function usePublishStory(id: string) {
  return useStoryMutation((visibility: Published) => api<{ slug: string }>(`/stories/${id}/publish`, { method: 'POST', body: { visibility } }), id)
}

export function useUnpublishStory(id: string) {
  return useStoryMutation<void, void>(() => api<void>(`/stories/${id}/unpublish`, { method: 'POST' }), id)
}

/** How the player shows a story: the full map with a floating dialog, or map and content side by side. */
export const LAYOUTS = ['explore', 'split'] as const
export type StoryLayout = (typeof LAYOUTS)[number]
export const LAYOUT_LABELS: Record<StoryLayout, { name: string; hint: string }> = {
  explore: { name: t('Exploração', 'Explore'), hint: t('Mapa completo com a narrativa flutuante', 'Full map with the floating story') },
  split: { name: 'Split', hint: t('Mapa à esquerda, slide com fotos e paradas à direita', 'Map on the left, slide with photos and stops on the right') },
}

export function useSetLayout(id: string) {
  return useStoryMutation<StoryLayout, Story>((layout) => api<Story>(`/stories/${id}/layout`, { method: 'PUT', body: { layout } }), id)
}

/** Picks the player's theme. */
export function useSetMusic(id: string) {
  return useStoryMutation<MusicTheme, Story>((music) => api<Story>(`/stories/${id}/music`, { method: 'PUT', body: { music } }), id)
}

/** A published story as anyone with the link sees it (`GET /public/stories/:slug`). */
export type PublicStory = {
  title: string
  slug: string
  visibility: Published
  publishedAt: string | null
  views: number
  author: PublicAuthor
  /** "Feito com Bagtale" on the player (`plans.branding`). */
  branding: boolean
  music: MusicTheme
  layout: StoryLayout
  slides: Array<Pick<Slide, 'position' | 'title' | 'place' | 'lng' | 'lat' | 'text' | 'photos' | 'country' | 'countryCode' | 'region' | 'city'>>
}

export const publicStoryQuery = (slug: string) =>
  queryOptions({
    queryKey: ['public-stories', slug],
    queryFn: () => api<PublicStory>(`/public/stories/${slug}`),
    retry: false,
  })

/** The address a published story is shared at. */
export function storyLink(slug: string) {
  return `${window.location.origin}/h/${slug}`
}

/** A public story in the community list (`GET /community`). */
export type CommunityStory = {
  slug: string
  title: string
  coverPhotos: SlidePhoto[]
  destination: string | null
  /** The first slide's text, shortened. */
  excerpt: string | null
  publishedAt: string | null
  views: number
  slideCount: number
  author: PublicAuthor
}

/** An author as anyone sees them. */
export type PublicAuthor = { name: string; look: Look; profileSlug: string }

export const communityQuery = queryOptions({
  queryKey: ['community'],
  queryFn: () => api<CommunityStory[]>('/community'),
})

/** "1 visualização", "12 visualizações". */
export function viewsLabel(views: number) {
  return plural(views, ['visualização', 'view'], ['visualizações', 'views'])
}

/** Why someone reports a story ("Denunciar"), as `POST /public/stories/:slug/report` takes it. */
export const REPORT_REASONS = [
  { value: 'offensive', label: t('Ofensivo, ódio ou assédio', 'Offensive, hate or harassment') },
  { value: 'sexual', label: t('Nudez ou conteúdo sexual', 'Nudity or sexual content') },
  { value: 'violence', label: t('Violência ou perigo', 'Violence or danger') },
  { value: 'spam', label: t('Spam ou propaganda', 'Spam or advertising') },
  { value: 'privacy', label: t('Expõe dados ou fotos de alguém', "Exposes someone's data or photos") },
  { value: 'copyright', label: t('Usa conteúdo de outra pessoa', "Uses someone else's content") },
  { value: 'other', label: t('Outro motivo', 'Other reason') },
] as const
export type ReportReason = (typeof REPORT_REASONS)[number]['value']
export const REPORT_MESSAGE_MAX = 500

/** Reports a published story to moderation; the author is never told who did. */
export function useReportStory(slug: string) {
  return useMutation({
    mutationFn: (body: { reason: ReportReason; message?: string }) =>
      api<void>(`/public/stories/${slug}/report`, { method: 'POST', body }),
  })
}
