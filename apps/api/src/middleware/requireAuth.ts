import { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../lib/tokens'

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies['access_token']
  if (!token) {
    res.status(401).json({ error: 'Not authenticated' })
    return
  }
  try {
    const payload = verifyAccessToken(token)
    res.locals.userId = payload.sub
    next()
  } catch {
    res.status(401).json({ error: 'Token expired or invalid' })
  }
}
