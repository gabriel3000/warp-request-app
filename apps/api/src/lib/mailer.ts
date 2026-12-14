import { Resend } from 'resend'

export interface SubmissionNotification {
  to: string
  formName: string
  siteName: string
  name: string
  email: string
  message: string
}

export interface Mailer {
  sendSubmissionNotification(n: SubmissionNotification): Promise<void>
}

// Strip CR/LF so visitor-controlled text can never break out of a header line.
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ')

export function buildNotification(n: SubmissionNotification) {
  return {
    subject: oneLine(`New message from ${n.name} via ${n.siteName}`),
    // Plain text only: no HTML means no HTML injection from visitor input.
    text: [
      `You have a new submission on "${n.formName}" (${n.siteName}).`,
      '',
      `Name:  ${n.name}`,
      `Email: ${n.email}`,
      '',
      n.message,
      '',
      '—',
      'Reply to this email to respond directly to the sender.',
    ].join('\n'),
  }
}

export function createResendMailer(apiKey: string, from: string): Mailer {
  const resend = new Resend(apiKey)
  return {
    async sendSubmissionNotification(n) {
      const { subject, text } = buildNotification(n)
      const { error } = await resend.emails.send({
        from,
        to: n.to,
        replyTo: n.email, // lets the business hit "Reply" and reach the visitor
        subject,
        text,
      })
      if (error) throw new Error(`Resend error: ${error.message}`)
    },
  }
}

/** Logs instead of sending. Used in local development when no API key is set. */
export const consoleMailer: Mailer = {
  async sendSubmissionNotification(n) {
    const { subject, text } = buildNotification(n)
    console.log(`[mail:dev] to=${n.to}\nSubject: ${subject}\n\n${text}\n`)
  },
}
