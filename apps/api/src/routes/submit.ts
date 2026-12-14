// Public endpoint that receives contact form submissions from client websites.
//
//   POST /api/forms/:formId/submit
//
// Request pipeline, cheapest checks first:
//   1. Form exists                    → 404
//   2. Browser origin matches the form's site (per-form CORS) → 403
//   3. Rate limit per visitor + form  → 429
//   4. Honeypot field filled          → fake 201, nothing saved
//   5. Field validation               → 400 with per-field messages
//   6. Turnstile token verified       → 403
//   7. Save, then email the business  → 201
//
// This router is mounted *before* the app-wide CORS middleware, because the
// app-wide policy only allows the dashboard origin.

import express, { Router, type Request, type Response } from 'express'
import type { FormStore, PublicForm } from '../lib/store'
import type { Mailer } from '../lib/mailer'
import type { TurnstileVerifier } from '../lib/turnstile'
import type { RateLimiter } from '../lib/rateLimit'
import { validateSubmission } from '../lib/validateSubmission'

export interface SubmitDeps {
  store: FormStore
  mailer: Mailer
  verifyTurnstile: TurnstileVerifier
  rateLimiter: RateLimiter
  /** Extra origins allowed for every form, e.g. http://localhost:8080 in development. */
  extraOrigins?: string[]
}

export const HONEYPOT_FIELD = 'website'
export const TURNSTILE_FIELD = 'cf-turnstile-response'

/** A form accepts posts from its site's domain over HTTPS, with or without www. */
export function allowedOrigins(domain: string, extra: string[] = []): Set<string> {
  const bare = domain.replace(/^www\./, '').toLowerCase()
  return new Set([`https://${bare}`, `https://www.${bare}`, ...extra])
}

export function createSubmitRouter(deps: SubmitDeps): Router {
  const { store, mailer, verifyTurnstile, rateLimiter, extraOrigins = [] } = deps
  const router = Router()

  // Small body limit: a contact form never needs more, and it caps abuse.
  router.use(express.json({ limit: '16kb' }))
  router.use(express.urlencoded({ extended: false, limit: '16kb' }))

  /**
   * Resolves the form and applies CORS headers. Returns the form if the
   * request may proceed, or null after already sending an error response.
   */
  async function resolveForm(req: Request<{ formId: string }>, res: Response): Promise<PublicForm | null> {
    const form = await store.findPublicForm(req.params.formId)
    if (!form) {
      res.status(404).json({ ok: false, error: 'Form not found' })
      return null
    }

    const origin = req.get('origin')
    res.vary('Origin')
    // Requests with no Origin header (curl, server-to-server) are not browser
    // cross-origin requests, so CORS doesn't apply. Turnstile still gates them.
    if (origin) {
      if (!allowedOrigins(form.site.domain, extraOrigins).has(origin)) {
        res.status(403).json({ ok: false, error: 'Origin not allowed for this form' })
        return null
      }
      res.set('Access-Control-Allow-Origin', origin)
    }
    return form
  }

  router.options('/:formId/submit', async (req, res) => {
    const form = await resolveForm(req, res)
    if (!form) return
    res
      .set('Access-Control-Allow-Methods', 'POST')
      .set('Access-Control-Allow-Headers', 'Content-Type')
      .set('Access-Control-Max-Age', '86400')
      .sendStatus(204)
  })

  router.post('/:formId/submit', async (req, res) => {
    const form = await resolveForm(req, res)
    if (!form) return

    // req.ip is only the real client address when `trust proxy` is configured
    // correctly for the deployment. It's held in memory only, never stored.
    if (!rateLimiter.hit(`${form.id}:${req.ip}`)) {
      res.status(429).json({ ok: false, error: 'Too many submissions. Please try again later.' })
      return
    }

    const body = (req.body ?? {}) as Record<string, unknown>

    // Bots fill every field they find. Pretend it worked so they don't adapt.
    if (typeof body[HONEYPOT_FIELD] === 'string' && body[HONEYPOT_FIELD] !== '') {
      res.status(201).json({ ok: true })
      return
    }

    const result = validateSubmission(body)
    if (!result.ok) {
      res.status(400).json({ ok: false, error: 'Please fix the highlighted fields', fields: result.fields })
      return
    }

    const token = typeof body[TURNSTILE_FIELD] === 'string' ? body[TURNSTILE_FIELD] : ''
    if (!(await verifyTurnstile(token, req.ip))) {
      res.status(403).json({ ok: false, error: 'Spam check failed. Please refresh the page and try again.' })
      return
    }

    await store.createSubmission({ formId: form.id, ...result.value })

    // The submission is safely stored, so an email outage shouldn't surface to
    // the visitor as a failure: the business still sees it in the dashboard.
    if (form.notificationEmail) {
      try {
        await mailer.sendSubmissionNotification({
          to: form.notificationEmail,
          formName: form.name,
          siteName: form.site.name,
          ...result.value,
        })
      } catch (err) {
        console.error(`Notification email failed for form ${form.id}:`, err)
      }
    }

    res.status(201).json({ ok: true })
  })

  return router
}
