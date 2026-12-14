// Types shared between the API and the dashboard. Shapes here are the JSON
// wire format, so dates are ISO strings rather than Date objects.

export interface FormSummary {
  id: string
  name: string
  notificationEmail: string | null
  site: { id: string; name: string; domain: string }
  submissionCount: number
}

export interface SubmissionDTO {
  id: string
  name: string
  email: string
  message: string
  createdAt: string
}

export interface SubmissionsPage {
  submissions: SubmissionDTO[]
  /** Pass back as `?cursor=` to fetch the next page; null on the last page. */
  nextCursor: string | null
}

/** Body accepted by POST /api/forms/:formId/submit */
export interface SubmitRequest {
  name: string
  email: string
  message: string
  /** Turnstile token. The widget adds this field to the form automatically. */
  'cf-turnstile-response': string
  /** Honeypot. Must be left empty; humans never see it. */
  website?: string
}

export type SubmitResponse =
  | { ok: true }
  | { ok: false; error: string; fields?: Partial<Record<'name' | 'email' | 'message', string>> }
