// Server-side verification of Cloudflare Turnstile tokens.
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstileVerifier = (token: string, remoteIp?: string) => Promise<boolean>

export function createTurnstileVerifier(
  secret: string,
  fetchImpl: typeof fetch = fetch,
): TurnstileVerifier {
  return async (token, remoteIp) => {
    if (!token) return false
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp) body.set('remoteip', remoteIp)

    try {
      const res = await fetchImpl(SITEVERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) return false
      const data = (await res.json()) as { success?: boolean }
      return data.success === true
    } catch (err) {
      // Fail closed: if Cloudflare is unreachable we reject rather than let
      // unverified traffic through.
      console.error('Turnstile verification failed:', err)
      return false
    }
  }
}

/** Accepts every token. Only used in local development when no secret is set. */
export const allowAllVerifier: TurnstileVerifier = async () => true
