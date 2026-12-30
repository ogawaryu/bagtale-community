import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { sessionQuery, type Session } from './session'
import { api } from './api'
import type { Look } from './look'
import type { CommunityStory } from './stories'

// Mirrors backend/src/profiles/profile.dto.ts.
export const PROFILE_TITLE_MAX = 60
export const PROFILE_BIO_MAX = 300

/** An adventurer's public page (`GET /public/profiles/:slug`). */
export type Profile = {
  slug: string
  name: string
  look: Look
  /** "Apoiador fundador" badge. */
  title: string | null
  bio: string | null
  /** The one viewing is its owner, who can edit it. */
  isOwner: boolean
  stories: CommunityStory[]
}

export const profileQuery = (slug: string) =>
  queryOptions({
    queryKey: ['profiles', slug],
    queryFn: () => api<Profile>(`/public/profiles/${slug}`),
    retry: false,
  })

export function useUpdateProfile(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { title: string; bio: string }) => api<{ title: string | null; bio: string | null }>('/profile', { method: 'PUT', body }),
    onSuccess: (saved) =>
      queryClient.setQueryData<Profile>(profileQuery(slug).queryKey, (profile) => (profile ? { ...profile, ...saved } : profile)),
  })
}

/** The address of an adventurer's page: `/p/<username>`. */
export function profileLink(slug: string) {
  return `${window.location.origin}/p/${slug}`
}

// Mirrors backend/src/profiles/username.ts.
export const USERNAME_MAX = 30

/** Whether a username can be the signed-in adventurer's (`GET /profile/username?u=`). */
export type UsernameStatus = { username: string; available: boolean; message: string | null }

export function checkUsername(username: string, signal?: AbortSignal) {
  return api<UsernameStatus>(`/profile/username?u=${encodeURIComponent(username)}`, { signal })
}

/** Saves a new username; the session gets it at once (the page's address changes). */
export function useChangeUsername() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (username: string) => api<Session>('/profile/username', { method: 'PUT', body: { username } }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
}
