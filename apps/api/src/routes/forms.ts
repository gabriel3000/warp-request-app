// Authenticated endpoints the dashboard uses to read forms and submissions.
//
//   GET /api/forms                              forms on the user's sites
//   GET /api/forms/:formId/submissions?cursor=  paginated, newest first

import { Router } from 'express'
import type { SubmissionsPage } from '@warp-request/types'
import type { FormStore } from '../lib/store'
import { requireAuth } from '../middleware/requireAuth'

export const PAGE_SIZE = 25

export function createFormsRouter(store: FormStore): Router {
  const router = Router()
  router.use(requireAuth)

  router.get('/', async (_req, res) => {
    res.json(await store.listFormsForUser(res.locals.userId))
  })

  router.get('/:formId/submissions', async (req, res) => {
    const { formId } = req.params
    // 404 rather than 403 so we don't confirm another account's form IDs exist.
    if (!(await store.userOwnsForm(res.locals.userId, formId))) {
      res.status(404).json({ error: 'Form not found' })
      return
    }

    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined
    // Fetch one extra row to learn whether another page exists.
    const rows = await store.listSubmissions(formId, { limit: PAGE_SIZE + 1, cursor })
    const hasMore = rows.length > PAGE_SIZE
    const submissions = hasMore ? rows.slice(0, PAGE_SIZE) : rows

    const page: SubmissionsPage = {
      submissions,
      nextCursor: hasMore ? submissions[submissions.length - 1].id : null,
    }
    res.json(page)
  })

  return router
}
