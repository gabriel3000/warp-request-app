// Shared test utilities: an in-memory FormStore and a tiny HTTP harness that
// runs an Express app on an ephemeral port and talks to it with real fetch.

import type { Express } from 'express'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import type { FormStore, PublicForm } from '../lib/store'
import type { SubmissionDTO } from '@warp-request/types'

interface FakeForm extends PublicForm {
  ownerId: string
  submissions: SubmissionDTO[]
}

export function createMemoryStore(forms: FakeForm[]): FormStore & { forms: FakeForm[] } {
  let seq = 0
  const byId = (id: string) => forms.find((f) => f.id === id)
  return {
    forms,
    async findPublicForm(id) {
      const f = byId(id)
      return f ? { id: f.id, name: f.name, notificationEmail: f.notificationEmail, site: f.site } : null
    },
    async createSubmission({ formId, ...data }) {
      const sub = { id: `sub_${++seq}`, ...data, createdAt: new Date().toISOString() }
      byId(formId)!.submissions.unshift(sub)
      return { id: sub.id }
    },
    async listFormsForUser(userId) {
      return forms
        .filter((f) => f.ownerId === userId)
        .map((f) => ({
          id: f.id,
          name: f.name,
          notificationEmail: f.notificationEmail,
          site: { id: `site_${f.id}`, ...f.site },
          submissionCount: f.submissions.length,
        }))
    },
    async userOwnsForm(userId, formId) {
      return byId(formId)?.ownerId === userId
    },
    async listSubmissions(formId, { limit, cursor }) {
      const all = byId(formId)?.submissions ?? []
      const start = cursor ? all.findIndex((s) => s.id === cursor) + 1 : 0
      return all.slice(start, start + limit)
    },
  }
}

export async function serve(app: Express) {
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s))
  })
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
