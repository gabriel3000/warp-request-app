# WarpRequest

[![CI](https://github.com/gabriel3000/warp-request-app/actions/workflows/ci.yml/badge.svg)](https://github.com/gabriel3000/warp-request-app/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A privacy-first toolkit for small business websites: contact forms, a submissions inbox, booking, and analytics that respect visitors.**

Small businesses usually stitch these together from several SaaS products, each with its own tracking scripts, cookie banners and monthly fees. WarpRequest is a single, self-hostable alternative: paste one snippet into your site and the messages land in your inbox and your dashboard. It's open source and free to self-host, with a hosted version at warprequest.com.

It's being built alongside its first customer, **Gloucester Boxing Club**, starting with the contact form on their website.

---

## Status

| Feature | Status |
| --- | --- |
| Embeddable contact form (honeypot + Cloudflare Turnstile, per-site CORS, rate limiting) | ✅ Built |
| Email notifications via Resend, with reply-to set to the visitor | ✅ Built |
| Dashboard auth (rotating refresh tokens in httpOnly cookies) | ✅ Built |
| Dashboard: submissions inbox and embed-code generator | ✅ Built |
| Booking scheduler | 🗓 Planned (schema in place) |
| Consent-gated, cookieless traffic analytics | 🗓 Planned (schema in place) |

## How it works

```mermaid
flowchart LR
    V[Visitor on client site] -- "POST /api/forms/:id/submit" --> API
    V -. Turnstile challenge .-> CF[Cloudflare]
    API -- verify token --> CF
    API -- save --> DB[(PostgreSQL)]
    API -- notify --> R[Resend] --> O[Business inbox]
    D[Dashboard<br/>React 19] -- "httpOnly cookie auth" --> API
```

A submission passes through a short pipeline, cheapest checks first, so spam is rejected before it costs a database write or a Cloudflare round trip:

1. **Form lookup**: unknown form IDs get a `404`.
2. **Per-form CORS**: browsers may only post from the form's own site (`https://example.com` or `https://www.example.com`). Each form trusts its own client's domain, while the dashboard API trusts only the dashboard.
3. **Rate limit**: 5 submissions per visitor per form every 10 minutes.
4. **Honeypot**: a field hidden from humans. Bots that fill it get a fake success response so they have no signal to adapt to.
5. **Validation**: trimmed, length-capped, with per-field error messages.
6. **Cloudflare Turnstile**: the token is verified server-side and fails closed if Cloudflare is unreachable.
7. **Persist, then notify**: the submission is saved first. If the email provider is down, the visitor still sees success and the message is in the dashboard.

## Design decisions

- **Testable without a database.** Routes depend on a small `FormStore` interface and get the mailer, Turnstile verifier and rate limiter injected. Tests run the real Express app over HTTP against an in-memory store, so the suite runs in well under a second with no Docker.
- **Auth that the browser can't leak.** Access tokens (15 min) and refresh tokens (7 days) live in `httpOnly`, `Secure`, `SameSite=Strict` cookies, so JavaScript never sees them. Refresh tokens are stored server-side and rotated on every use. The dashboard shares a single in-flight refresh across concurrent requests so rotation can't race.
- **No HTML in notification emails.** Visitor input goes out as plain text with CR/LF stripped from the subject line, which rules out HTML and header injection.
- **Privacy by construction.** Visitor IPs are used only in memory, for rate limiting. Nothing about a visitor is stored except what they typed into the form. The planned analytics follows the same rules: nothing is sent before consent, Global Privacy Control is honored, there are no cookies, and unique visitors are counted with `hash(IP + user agent + daily rotating salt)`, so they can't be tracked across days.
- **No-framework embed.** The snippet is plain HTML and about 30 lines of vanilla JS, so it works on Squarespace, WordPress, static HTML, anything.

## Tech stack

| | |
| --- | --- |
| API | Node.js, Express 5, TypeScript, Prisma 7 (PostgreSQL) |
| Dashboard | React 19, Vite, React Router, Zustand |
| Spam & email | Cloudflare Turnstile, Resend |
| Testing & CI | Vitest, GitHub Actions |
| Deploy | Docker, Railway |

```
apps/
  api/          Express API
    src/routes/   auth, public submit endpoint, dashboard form endpoints
    src/lib/      store, mailer, Turnstile, rate limiter, validation
    prisma/       schema, migrations, seed
  dashboard/    React dashboard
packages/
  types/        Request/response types shared by the API and dashboard
examples/
  contact-form.html   Standalone demo page for the embeddable form
```

## Getting started

**Prerequisites:** Node.js 20+ and Docker (for PostgreSQL).

```bash
git clone https://github.com/gabriel3000/warp-request-app.git
cd warp-request-app
npm install

# 1. Start PostgreSQL
docker compose up -d postgres

# 2. Configure the API (then fill in the two token secrets)
cp apps/api/.env.example apps/api/.env
cp apps/dashboard/.env.example apps/dashboard/.env.local

# 3. Create the schema and a demo account
cd apps/api && npx prisma migrate dev && npm run db:seed && cd ../..

# 4. Run everything
npm run dev:api        # http://localhost:4000
npm run dev:dashboard  # http://localhost:5173
```

Log in with `demo@warprequest.com` / `password123`. **Forms** shows the embed code for the seeded form.

Without `TURNSTILE_SECRET` or `RESEND_API_KEY`, development mode skips the spam check and prints emails to the console, so nothing external is needed to try it out. To test the embed end to end, put your form ID into `examples/contact-form.html` and serve it with `npx serve examples -l 8080`.

### Scripts

| Command | |
| --- | --- |
| `npm test` | Run the API test suite |
| `npm run typecheck` | Type-check the API and dashboard |
| `npm run build` | Production build of both apps |

## API

| Method | Path | Auth | |
| --- | --- | --- | --- |
| `POST` | `/api/forms/:formId/submit` | Public (Turnstile) | Submit a contact form. Accepts JSON or url-encoded bodies |
| `POST` | `/api/auth/login` | – | Sets auth cookies |
| `POST` | `/api/auth/refresh` | Refresh cookie | Rotates the refresh token |
| `POST` | `/api/auth/logout` | – | Revokes the refresh token, clears cookies |
| `GET` | `/api/auth/me` | ✔ | Current user |
| `GET` | `/api/forms` | ✔ | The user's forms with submission counts |
| `GET` | `/api/forms/:formId/submissions?cursor=` | ✔ | Submissions, newest first, cursor-paginated |
| `GET` | `/api/health` | – | Health check |

Submit responses: `201 { ok: true }`, `400` with per-field `fields`, `403` (origin or Turnstile), `404`, `429`.

## Roadmap

- [ ] Create and edit sites and forms from the dashboard (currently seeded)
- [ ] Booking scheduler with availability rules and confirmation emails
- [ ] Analytics tag: consent-gated, GPC-aware, cookieless, under 2 KB
- [ ] Form funnel analytics (impression → focus → submit) using the existing `FormEvent` model
- [ ] Shared rate-limit store (Redis) for horizontal scaling

## License

[MIT](LICENSE)
