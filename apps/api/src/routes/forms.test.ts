import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createFormsRouter, PAGE_SIZE } from './forms'
import { signAccessToken } from '../lib/tokens'
import type { FormSummary, SubmissionsPage } from '@warp-request/types'
import { createMemoryStore, serve } from '../test/helpers'

const submissions = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => ({
  id: `sub_${i}`,
  name: `Visitor ${i}`,
  email: `v${i}@example.com`,
  message: 'Hello',
  createdAt: new Date(2026, 0, 1, 0, 0, PAGE_SIZE + 5 - i).toISOString(),
}))

let server: Awaited<ReturnType<typeof serve>>

beforeEach(async () => {
  const store = createMemoryStore([
    {
      id: 'form_mine',
      name: 'Contact Form',
      notificationEmail: null,
      site: { name: 'Gloucester Boxing Club', domain: 'gloucesterboxingclub.com' },
      ownerId: 'user_1',
      submissions,
    },
    {
      id: 'form_theirs',
      name: 'Other Form',
      notificationEmail: null,
      site: { name: 'Someone Else', domain: 'someone.example' },
      ownerId: 'user_2',
      submissions: [],
    },
  ])
  const app = express()
  app.use(cookieParser())
  app.use('/api/forms', createFormsRouter(store))
  server = await serve(app)
})

afterEach(() => server.close())

const asUser = (userId: string) => ({ headers: { Cookie: `access_token=${signAccessToken(userId)}` } })

describe('GET /api/forms', () => {
  it('requires authentication', async () => {
    const res = await fetch(`${server.url}/api/forms`)
    expect(res.status).toBe(401)
  })

  it('lists only the caller’s forms, with submission counts', async () => {
    const res = await fetch(`${server.url}/api/forms`, asUser('user_1'))
    const forms = (await res.json()) as FormSummary[]
    expect(forms).toHaveLength(1)
    expect(forms[0]).toMatchObject({ id: 'form_mine', submissionCount: PAGE_SIZE + 5 })
  })
})

describe('GET /api/forms/:formId/submissions', () => {
  it('pages through submissions with a cursor', async () => {
    const first = (await (
      await fetch(`${server.url}/api/forms/form_mine/submissions`, asUser('user_1'))
    ).json()) as SubmissionsPage
    expect(first.submissions).toHaveLength(PAGE_SIZE)
    expect(first.nextCursor).toBe(`sub_${PAGE_SIZE - 1}`)

    const second = (await (
      await fetch(`${server.url}/api/forms/form_mine/submissions?cursor=${first.nextCursor}`, asUser('user_1'))
    ).json()) as SubmissionsPage
    expect(second.submissions.map((s) => s.id)).toEqual(
      submissions.slice(PAGE_SIZE).map((s) => s.id),
    )
    expect(second.nextCursor).toBeNull()
  })

  it('hides other accounts’ forms behind a 404', async () => {
    const res = await fetch(`${server.url}/api/forms/form_theirs/submissions`, asUser('user_1'))
    expect(res.status).toBe(404)
  })
})
