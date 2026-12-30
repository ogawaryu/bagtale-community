import { redirect } from '@tanstack/react-router'
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from './api'
import type { Look } from './look'

/** The signed-in adventurer; `color` and `hair` are their 2D character's look. */
export type SessionUser = {
  id: string
  role: 'adventurer' | 'root'
  name: string
  email: string
  color: string
  hair: string
  look: Look
  /** Their username, their public page's address: `/p/<profileSlug>`. */
  profileSlug: string
  /** Went through the "Como usar" tour (it opens by itself until then). */
  onboarded: boolean
  /** Opened the link e-mailed at signup; until then the app shows /confirmar-email. */
  emailConfirmed: boolean
}

export type Session = { user: SessionUser }

/** The current session, or null when nobody is signed in. */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async (): Promise<Session | null> => {
    try {
      return await api<Session>('/auth/me')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  staleTime: Infinity,
})

/** The API's answer to a signed-in user who hasn't confirmed their e-mail yet. */
export const EMAIL_UNCONFIRMED = 'email_unconfirmed'

/** Route guard: sends visitors who aren't signed in to /login, and unconfirmed ones to /confirmar-email. */
export async function requireSession({ context }: { context: { queryClient: QueryClient } }) {
  const session = await context.queryClient.ensureQueryData(sessionQuery)
  if (!session) throw redirect({ to: '/login' })
  if (!session.user.emailConfirmed) throw redirect({ to: '/confirmar-email' })
  return { user: session.user }
}

/** Sends the confirmation link again (a few times a day). */
export function useResendConfirmation() {
  return useMutation({
    mutationFn: () => api<void>('/auth/resend-confirmation', { method: 'POST' }),
  })
}

/** Opens the link from the confirmation e-mail. */
export function useConfirmEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => api<void>('/auth/confirm-email', { method: 'POST', body: { token } }),
    // The e-mail's link opens a new tab, whose first session request may still be on its way, from
    // before the confirmation: invalidating alone would wait for that one (a query with no data yet
    // joins the request in flight). Cancel it, then ask again.
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: sessionQuery.queryKey })
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey })
    },
  })
}

/** E-mails a link to choose a new password (2 a day per account). */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => api<void>('/auth/forgot-password', { method: 'POST', body: { email } }),
  })
}

/** Sets the new password from the e-mailed link and signs in. */
export function useResetPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { token: string; newPassword: string }) => api<Session>('/auth/reset-password', { method: 'POST', body }),
    onSuccess: (session) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
      queryClient.setQueryData(sessionQuery.queryKey, session)
    },
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => api<Session>('/auth/login', { method: 'POST', body }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
}

export function useSignup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; email: string; password: string; acceptTerms: boolean; termsVersion: string }) =>
      api<Session>('/auth/signup', { method: 'POST', body }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.setQueryData(sessionQuery.queryKey, null)
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
    },
  })
}

export function useUpdateLook() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (look: Look) => api<Session>('/auth/look', { method: 'PUT', body: { look } }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
}

/** Signs out the other devices; the server renews this one's cookie. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (newPassword: string) => api<void>('/auth/password', { method: 'PUT', body: { newPassword } }),
  })
}

/**
 * Deletes the signed-in adventurer's account for good, confirming with their password: the
 * subscription ends, stories and photos go with it. Clears every cached query after.
 */
export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (password: string) => api<void>('/account', { method: 'DELETE', body: { password } }),
    onSuccess: () => {
      queryClient.setQueryData(sessionQuery.queryKey, null)
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' })
    },
  })
}

export function useUpdateName() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api<Session>('/auth/name', { method: 'PUT', body: { name } }),
    onSuccess: (session) => queryClient.setQueryData(sessionQuery.queryKey, session),
  })
}
