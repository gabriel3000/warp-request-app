import 'dotenv/config'
import { createApp } from './app'
import { prisma } from './lib/prisma'
import { createPrismaStore } from './lib/store'
import { createResendMailer, consoleMailer } from './lib/mailer'
import { createTurnstileVerifier, allowAllVerifier } from './lib/turnstile'
import { createRateLimiter } from './lib/rateLimit'

const isProd = process.env.NODE_ENV === 'production'
const env = process.env

// Fail fast on missing configuration instead of failing on the first request.
const required = ['DATABASE_URL', 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET']
if (isProd) required.push('TURNSTILE_SECRET', 'RESEND_API_KEY', 'CLIENT_ORIGIN')
if (isProd || env.RESEND_API_KEY) required.push('EMAIL_FROM')
const missing = required.filter((k) => !env[k])
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`)
  process.exit(1)
}

if (!env.TURNSTILE_SECRET) console.warn('TURNSTILE_SECRET not set: spam verification is DISABLED (dev only)')
if (!env.RESEND_API_KEY) console.warn('RESEND_API_KEY not set: notification emails will be logged, not sent')

const app = createApp({
  clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  // A hop count ("1") or an Express trust-proxy string ("loopback").
  trustProxy: env.TRUST_PROXY
    ? /^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY
    : undefined,
  store: createPrismaStore(prisma),
  mailer: env.RESEND_API_KEY ? createResendMailer(env.RESEND_API_KEY, env.EMAIL_FROM!) : consoleMailer,
  verifyTurnstile: env.TURNSTILE_SECRET ? createTurnstileVerifier(env.TURNSTILE_SECRET) : allowAllVerifier,
  // 5 submissions per visitor per form every 10 minutes.
  rateLimiter: createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 }),
  extraOrigins: env.FORM_EXTRA_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean),
})

const PORT = Number(env.PORT ?? 4000)
app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`)
})
