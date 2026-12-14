import { describe, expect, it, vi } from 'vitest'
import { validateSubmission, LIMITS } from './validateSubmission'
import { createRateLimiter } from './rateLimit'
import { createTurnstileVerifier } from './turnstile'
import { buildNotification } from './mailer'

describe('validateSubmission', () => {
  it('trims fields and lowercases the email', () => {
    expect(validateSubmission({ name: '  Ali ', email: ' ALI@Example.COM ', message: ' Hi ' })).toEqual({
      ok: true,
      value: { name: 'Ali', email: 'ali@example.com', message: 'Hi' },
    })
  })

  it('reports every invalid field at once', () => {
    const r = validateSubmission({ name: '', email: 'nope', message: 'x'.repeat(LIMITS.message + 1) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.fields).sort()).toEqual(['email', 'message', 'name'])
  })

  it('treats non-string values and missing bodies as empty', () => {
    expect(validateSubmission({ name: 42, email: ['a@b.co'], message: {} }).ok).toBe(false)
    expect(validateSubmission(undefined).ok).toBe(false)
  })
})

describe('createRateLimiter', () => {
  it('allows `limit` hits per window, then recovers once the window passes', () => {
    let t = 0
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t })
    expect([rl.hit('a'), rl.hit('a'), rl.hit('a')]).toEqual([true, true, false])
    expect(rl.hit('b')).toBe(true) // keys are independent
    t = 1001
    expect(rl.hit('a')).toBe(true)
  })
})

describe('createTurnstileVerifier', () => {
  const respond = (body: unknown, ok = true) =>
    vi.fn(async () => ({ ok, json: async () => body }) as Response)

  it('posts the secret, token and IP to Cloudflare', async () => {
    const fetchImpl = respond({ success: true })
    const verify = createTurnstileVerifier('secret', fetchImpl)

    expect(await verify('tok', '203.0.113.7')).toBe(true)
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    const sent = init.body as URLSearchParams
    expect(Object.fromEntries(sent)).toEqual({ secret: 'secret', response: 'tok', remoteip: '203.0.113.7' })
  })

  it('fails closed on a rejected token, an empty token, an HTTP error or a network error', async () => {
    expect(await createTurnstileVerifier('s', respond({ success: false }))('tok')).toBe(false)
    expect(await createTurnstileVerifier('s', respond({ success: true }))('')).toBe(false)
    expect(await createTurnstileVerifier('s', respond({}, false))('tok')).toBe(false)

    vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = vi.fn(async () => {
      throw new Error('network down')
    })
    expect(await createTurnstileVerifier('s', boom)('tok')).toBe(false)
  })
})

describe('buildNotification', () => {
  it('keeps visitor-supplied newlines out of the subject line', () => {
    const { subject } = buildNotification({
      to: 'a@b.co',
      formName: 'Contact',
      siteName: 'Acme Fitness',
      name: 'Eve\r\nBcc: victim@example.com',
      email: 'eve@example.com',
      message: 'hi',
    })
    expect(subject).not.toMatch(/[\r\n]/)
  })
})
