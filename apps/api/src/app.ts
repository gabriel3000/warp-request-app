import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import authRouter from './routes/auth'
import { createSubmitRouter, type SubmitDeps } from './routes/submit'
import { createFormsRouter } from './routes/forms'

export interface AppDeps extends SubmitDeps {
  /** The dashboard's origin, the only origin allowed on authenticated routes. */
  clientOrigin: string
  /** Value for Express's `trust proxy` setting (e.g. 1 behind one reverse proxy). */
  trustProxy?: boolean | number | string
}

export function createApp(deps: AppDeps) {
  const app = express()
  app.disable('x-powered-by')
  if (deps.trustProxy !== undefined) app.set('trust proxy', deps.trustProxy)

  // Public, embeddable endpoint with per-form CORS. Mounted before the
  // dashboard-only CORS policy below so client sites can reach it.
  app.use('/api/forms', createSubmitRouter(deps))

  app.use(cors({ origin: deps.clientOrigin, credentials: true }))
  app.use(express.json())
  app.use(cookieParser())

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/forms', createFormsRouter(deps.store))

  // Last-resort handler: always answer in JSON and never leak stack traces.
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status < 500 ? err.status : 500
    if (status === 500) console.error(err)
    res.status(status).json({ ok: false, error: status === 500 ? 'Internal server error' : err.message })
  })

  return app
}
