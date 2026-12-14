// Validates and normalizes the body of a public contact form submission.
// Hand-rolled rather than pulling in a schema library: the shape is tiny and
// every rule is visible in one place.

export const LIMITS = {
  name: 200,
  email: 254, // RFC 5321 practical maximum
  message: 5000,
} as const

// Deliberately permissive: one "@", something on each side, a dot in the
// domain, no whitespace. Real verification happens when the business replies.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface SubmissionInput {
  name: string
  email: string
  message: string
}

export type ValidationResult =
  | { ok: true; value: SubmissionInput }
  | { ok: false; fields: Partial<Record<keyof SubmissionInput, string>> }

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export function validateSubmission(body: unknown): ValidationResult {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const name = str(b.name)
  const email = str(b.email).toLowerCase()
  const message = str(b.message)

  const fields: Partial<Record<keyof SubmissionInput, string>> = {}

  if (!name) fields.name = 'Name is required'
  else if (name.length > LIMITS.name) fields.name = `Name must be ${LIMITS.name} characters or fewer`

  if (!email) fields.email = 'Email is required'
  else if (email.length > LIMITS.email || !EMAIL_RE.test(email)) fields.email = 'Enter a valid email address'

  if (!message) fields.message = 'Message is required'
  else if (message.length > LIMITS.message) fields.message = `Message must be ${LIMITS.message} characters or fewer`

  if (Object.keys(fields).length > 0) return { ok: false, fields }
  return { ok: true, value: { name, email, message } }
}
