// End-to-end checks that the pieces are wired together correctly: the public
// submit endpoint and the dashboard endpoints share the /api/forms prefix but
// have different CORS policies and auth requirements.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { createRateLimiter } from './lib/rateLimit'
import { createMemoryStore, serve } from './test/helpers'

const DASHBOARD = 'http://localhost:5173'
const CLIENT_SITE = 'https://acmefitness.example'

let server: Awaited<ReturnType<typeof serve>>
const store = createMemoryStore([
  {
    id: 'form_1',
    name: 'Contact Form',
    notificationEmail: null,
    site: { name: 'Acme Fitness', domain: 'acmefitness.example' },
    ownerId: 'user_1',
    submissions: [],
  },
])

beforeAll(async () => {
  const app = createApp({
    clientOrigin: DASHBOARD,
    store,
    mailer: { sendSubmissionNotification: vi.fn(async () => {}) },
    verifyTurnstile: async () => true,
    rateLimiter: createRateLimiter({ limit: 100, windowMs: 60_000 }),
  })
  server = await serve(app)
})

afterAll(() => server.close())

describe('createApp', () => {
  it('serves the health check', async () => {
    const res = await fetch(`${server.url}/api/health`)
    expect(await res.json()).toEqual({ status: 'ok' })
  })

  it('lets the client site submit to its form with its own CORS origin', async () => {
    const res = await fetch(`${server.url}/api/forms/form_1/submit`, {
      method: 'POST',
      headers: { Origin: CLIENT_SITE, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'a@example.com', message: 'Hi', 'cf-turnstile-response': 't' }),
    })
    expect(res.status).toBe(201)
    expect(res.headers.get('access-control-allow-origin')).toBe(CLIENT_SITE)
  })

  it('keeps dashboard routes behind auth with the dashboard-only CORS policy', async () => {
    const res = await fetch(`${server.url}/api/forms`, { headers: { Origin: CLIENT_SITE } })
    expect(res.status).toBe(401)
    expect(res.headers.get('access-control-allow-origin')).toBe(DASHBOARD)
  })

  it('returns JSON, not an HTML stack trace, for malformed bodies', async () => {
    const res = await fetch(`${server.url}/api/forms/form_1/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    })
    expect(res.status).toBe(400)
    expect(res.headers.get('content-type')).toMatch(/json/)
  })
})
