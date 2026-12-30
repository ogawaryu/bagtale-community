import { locale, t } from './i18n'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export class ApiError extends Error {
  readonly status: number
  /** The server's machine-readable reason, when it sends one (e.g. `email_unconfirmed`). */
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * Calls the backend with the session cookie. Throws ApiError with the server's message, which
 * NestJS sends as a string or, for validation errors, a list.
 */
export async function api<T>(path: string, { method = 'GET', body, signal }: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    credentials: 'include',
    // A FormData (a file upload) goes as is: the browser sets its multipart boundary. The backend
    // answers its messages in the app's language.
    headers: {
      'Accept-Language': locale,
      ...(body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    let message = t('Não foi possível falar com o servidor.', "Couldn't reach the server.")
    let code: string | undefined
    try {
      const data = (await response.json()) as { message?: string | string[]; code?: string }
      if (data.message) message = Array.isArray(data.message) ? data.message[0] : data.message
      code = data.code
    } catch {
      // Not JSON; keep the generic message.
    }
    throw new ApiError(response.status, message, code)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}
