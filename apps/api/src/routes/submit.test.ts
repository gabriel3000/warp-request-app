import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import { createSubmitRouter, allowedOrigins } from './submit'
import { createRateLimiter } from '../lib/rateLimit'
import { createMemoryStore, serve } from '../test/helpers'
import type { Mailer } from '../lib/mailer'
import type { SubmitResponse } from '@warp-request/types'

const ORIGIN = 'https://gloucesterboxingclub.com'

const validBody = {
  name: 'Rocky',
  email: 'rocky@example.com',
  message: 'What time are the beginner classes?',
  'cf-turnstile-response': 'valid-token',
}

function setup(overrides: { notificationEmail?: string | null; limit?: number } = {}) {
  const store = createMemoryStore([
    {
      id: 'form_1',
      name: 'Contact Form',
      notificationEmail: overrides.notificationEmail === undefined ? 'coach@example.com' : overrides.notificationEmail,
      site: { name: 'Gloucester Boxing Club', domain: 'gloucesterboxingclub.com' },
      ownerId: 'user_1',
      submissions: [],
    },
  ])
  const mailer: Mailer = { sendSubmissionNotification: vi.fn(async () => {}) }
  const verifyTurnstile = vi.fn(async (token: string) => token === 'valid-token')
  const app = express()
  app.use(
    '/api/forms',
    createSubmitRouter({
      store,
      mailer,
      verifyTurnstile,
      rateLimiter: createRateLimiter({ limit: overrides.limit ?? 100, windowMs: 60_000 }),
    }),
  )
  return { app, store, mailer, verifyTurnstile }
}

let ctx: ReturnType<typeof setup>
let server: Awaited<ReturnType<typeof serve>>

async function start(overrides?: Parameters<typeof setup>[0]) {
  ctx = setup(overrides)
  server = await serve(ctx.app)
}

function post(body: unknown, { formId = 'form_1', origin = ORIGIN as string | null } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (origin) headers.Origin = origin
  return fetch(`${server.url}/api/forms/${formId}/submit`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

afterEach(async () => {
  await server?.close()
})

describe('POST /api/forms/:formId/submit', () => {
  beforeEach(() => start())

  it('saves a valid submission and emails the business', async () => {
    const res = await post(validBody)

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ ok: true })
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)

    const [saved] = ctx.store.forms[0].submissions
    expect(saved).toMatchObject({ name: 'Rocky', email: 'rocky@example.com' })

    expect(ctx.mailer.sendSubmissionNotification).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'coach@example.com', email: 'rocky@example.com' }),
    )
  })

  it('accepts url-encoded bodies from plain HTML forms', async () => {
    const res = await fetch(`${server.url}/api/forms/form_1/submit`, {
      method: 'POST',
      body: new URLSearchParams(validBody),
    })
    expect(res.status).toBe(201)
    expect(ctx.store.forms[0].submissions).toHaveLength(1)
  })

  it('returns 404 for an unknown form', async () => {
    const res = await post(validBody, { formId: 'nope' })
    expect(res.status).toBe(404)
  })

  it('rejects browsers on an origin that does not own the form', async () => {
    const res = await post(validBody, { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(ctx.store.forms[0].submissions).toHaveLength(0)
  })

  it('silently drops submissions that fill the honeypot', async () => {
    const res = await post({ ...validBody, website: 'http://spam.example' })

    expect(res.status).toBe(201) // looks like success to the bot
    expect(ctx.store.forms[0].submissions).toHaveLength(0)
    expect(ctx.verifyTurnstile).not.toHaveBeenCalled()
    expect(ctx.mailer.sendSubmissionNotification).not.toHaveBeenCalled()
  })

  it('returns per-field errors for invalid input', async () => {
    const res = await post({ ...validBody, email: 'not-an-email', message: '   ' })
    const body = (await res.json()) as Extract<SubmitResponse, { ok: false }>

    expect(res.status).toBe(400)
    expect(body.fields).toEqual({
      email: expect.any(String),
      message: expect.any(String),
    })
  })

  it('rejects a failed Turnstile check', async () => {
    const res = await post({ ...validBody, 'cf-turnstile-response': 'forged' })
    expect(res.status).toBe(403)
    expect(ctx.store.forms[0].submissions).toHaveLength(0)
  })

  it('still succeeds when the notification email fails', async () => {
    vi.mocked(ctx.mailer.sendSubmissionNotification).mockRejectedValueOnce(new Error('Resend down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await post(validBody)

    expect(res.status).toBe(201)
    expect(ctx.store.forms[0].submissions).toHaveLength(1)
  })
})

describe('rate limiting and notification settings', () => {
  it('returns 429 once a visitor exceeds the limit', async () => {
    await start({ limit: 2 })
    expect((await post(validBody)).status).toBe(201)
    expect((await post(validBody)).status).toBe(201)
    expect((await post(validBody)).status).toBe(429)
  })

  it('skips email when the form has no notification address', async () => {
    await start({ notificationEmail: null })
    expect((await post(validBody)).status).toBe(201)
    expect(ctx.mailer.sendSubmissionNotification).not.toHaveBeenCalled()
  })
})

describe('CORS preflight', () => {
  beforeEach(() => start())

  it('allows the form’s own site', async () => {
    const res = await fetch(`${server.url}/api/forms/form_1/submit`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://www.gloucesterboxingclub.com', 'Access-Control-Request-Method': 'POST' },
    })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe('https://www.gloucesterboxingclub.com')
    expect(res.headers.get('access-control-allow-methods')).toBe('POST')
  })

  it('refuses other sites', async () => {
    const res = await fetch(`${server.url}/api/forms/form_1/submit`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    })
    expect(res.status).toBe(403)
  })
})

describe('allowedOrigins', () => {
  it('covers the bare and www hosts over HTTPS only', () => {
    expect([...allowedOrigins('www.Example.com')]).toEqual(['https://example.com', 'https://www.example.com'])
  })

  it('includes configured extra origins', () => {
    expect(allowedOrigins('example.com', ['http://localhost:8080']).has('http://localhost:8080')).toBe(true)
  })
})
