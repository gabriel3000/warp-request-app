// Data access for forms and submissions.
//
// Routes depend on the `FormStore` interface rather than on Prisma directly,
// so they can be tested against an in-memory fake with no database running.

import type { FormSummary, SubmissionDTO } from '@warp-request/types'

export interface PublicForm {
  id: string
  name: string
  notificationEmail: string | null
  site: { name: string; domain: string }
}

export interface FormStore {
  /** Looks up a form for the public submit endpoint. */
  findPublicForm(formId: string): Promise<PublicForm | null>
  createSubmission(data: {
    formId: string
    name: string
    email: string
    message: string
  }): Promise<{ id: string }>
  /** Forms on every site owned by `userId`. */
  listFormsForUser(userId: string): Promise<FormSummary[]>
  /** True if `formId` belongs to a site owned by `userId`. */
  userOwnsForm(userId: string, formId: string): Promise<boolean>
  /** Newest first. `cursor` is the id of the last submission already seen. */
  listSubmissions(
    formId: string,
    opts: { limit: number; cursor?: string },
  ): Promise<SubmissionDTO[]>
}

type PrismaLike = typeof import('./prisma').prisma

export function createPrismaStore(prisma: PrismaLike): FormStore {
  return {
    findPublicForm(formId) {
      return prisma.form.findUnique({
        where: { id: formId },
        select: {
          id: true,
          name: true,
          notificationEmail: true,
          site: { select: { name: true, domain: true } },
        },
      })
    },

    createSubmission(data) {
      return prisma.submission.create({ data, select: { id: true } })
    },

    async listFormsForUser(userId) {
      const forms = await prisma.form.findMany({
        where: { site: { userId } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
          notificationEmail: true,
          site: { select: { id: true, name: true, domain: true } },
          _count: { select: { submissions: true } },
        },
      })
      return forms.map(({ _count, ...f }) => ({ ...f, submissionCount: _count.submissions }))
    },

    async userOwnsForm(userId, formId) {
      const count = await prisma.form.count({ where: { id: formId, site: { userId } } })
      return count > 0
    },

    async listSubmissions(formId, { limit, cursor }) {
      const rows = await prisma.submission.findMany({
        where: { formId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, name: true, email: true, message: true, createdAt: true },
      })
      return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))
    },
  }
}
