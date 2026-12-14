// Minimal in-memory sliding-window rate limiter.
//
// Good enough for a single API instance. Keys live only in process memory and
// expire with the window, so client IPs are never persisted (see the privacy
// rules in the README). If the API is scaled horizontally this should move to
// a shared store such as Redis.

export interface RateLimiter {
  /** Records a hit for `key` and returns false if the key is over its limit. */
  hit(key: string): boolean
}

export function createRateLimiter(opts: {
  limit: number
  windowMs: number
  now?: () => number
}): RateLimiter {
  const { limit, windowMs, now = Date.now } = opts
  const hits = new Map<string, number[]>()
  let lastSweep = now()

  function sweep(t: number) {
    // Drop keys whose newest hit has aged out, so memory stays bounded.
    if (t - lastSweep < windowMs) return
    lastSweep = t
    for (const [key, times] of hits) {
      if (times[times.length - 1] <= t - windowMs) hits.delete(key)
    }
  }

  return {
    hit(key) {
      const t = now()
      sweep(t)
      const recent = (hits.get(key) ?? []).filter((ts) => ts > t - windowMs)
      if (recent.length >= limit) {
        hits.set(key, recent)
        return false
      }
      recent.push(t)
      hits.set(key, recent)
      return true
    },
  }
}
