# warp-request-app

Open-source, privacy-first toolkit for small businesses: contact form,
submissions dashboard, booking scheduler, and consent-gated traffic analytics.
Self-hostable for free; hosted for paying clients at warprequest.com.
First customer: Gloucester Boxing Club.

## Stack
- TypeScript everywhere
- `apps/api` — Node.js + Express + Prisma
- `apps/dashboard` — React 19 + Vite
- `packages/types` — shared TypeScript types
- Database: PostgreSQL + Prisma
- Auth: access + refresh tokens in httpOnly, Secure, SameSite=Strict cookies
- Tests: Vitest
- Deploy: Docker + Railway

## Monorepo layout
```
apps/
  api/        Express API
  dashboard/  React 19 + Vite client dashboard
packages/
  types/      Shared TypeScript types
```

## Build order
1. Contact form → POST /api/forms/:formId/submit → save to DB → email notification
2. Auth + dashboard to view submissions
3. Booking scheduler
4. Traffic analytics tag

## Contact form
- Spam: hidden honeypot field + Cloudflare Turnstile (server-side token verify)
- CORS: allow only the configured client origin
- Email notifications via Resend

## Privacy rules for analytics
- Send nothing until visitor consents; respect Global Privacy Control
- No cookies, no raw IPs stored
- Unique visitors via hash(IP + user agent + daily rotating salt)

## Rules
- Secrets in .env only — never commit keys (repo is public eventually)
- .env is gitignored; use .env.example for the template
