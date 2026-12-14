import { useAuthStore } from '../stores/authStore'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// Concurrent requests that all hit an expired access token share one refresh
// call instead of racing each other. That matters because refresh tokens rotate.
let refreshing: Promise<boolean> | null = null

function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/**
 * fetch() for the dashboard's own API. Sends auth cookies, transparently
 * refreshes an expired access token once, and logs the user out if the
 * session can't be recovered.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = () => fetch(path, { credentials: 'include', ...init })

  let res = await send()
  if (res.status === 401 && (await refreshSession())) res = await send()

  if (res.status === 401) {
    useAuthStore.getState().clearUser() // ProtectedRoute redirects to /login
    throw new ApiError(401, 'Your session has expired. Please log in again.')
  }

  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`)
  return data as T
}
