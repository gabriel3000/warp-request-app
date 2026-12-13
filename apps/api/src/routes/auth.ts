import { Router } from 'express'
import bcrypt from 'bcrypt'
import { prisma } from '../lib/prisma'
import { requireAuth } from '../middleware/requireAuth'
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  ACCESS_TTL_MS,
  REFRESH_TTL_MS,
} from '../lib/tokens'

const router = Router()

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge,
})

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body as { email: string; password: string }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }

  const accessToken = signAccessToken(user.id)
  const refreshToken = signRefreshToken(user.id)

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  })

  res
    .cookie('access_token', accessToken, cookieOpts(ACCESS_TTL_MS))
    .cookie('refresh_token', refreshToken, cookieOpts(REFRESH_TTL_MS))
    .json({ id: user.id, email: user.email, name: user.name })
})

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const token = req.cookies['refresh_token']
  if (!token) {
    res.status(401).json({ error: 'No refresh token' })
    return
  }

  try {
    const payload = verifyRefreshToken(token)

    const stored = await prisma.refreshToken.findUnique({ where: { token } })
    if (!stored || stored.expiresAt < new Date()) {
      res.status(401).json({ error: 'Refresh token invalid or expired' })
      return
    }

    // Rotate: delete old, issue new
    await prisma.refreshToken.delete({ where: { token } })
    const newRefresh = signRefreshToken(payload.sub)
    const newAccess = signAccessToken(payload.sub)

    await prisma.refreshToken.create({
      data: {
        token: newRefresh,
        userId: payload.sub,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    })

    res
      .cookie('access_token', newAccess, cookieOpts(ACCESS_TTL_MS))
      .cookie('refresh_token', newRefresh, cookieOpts(REFRESH_TTL_MS))
      .json({ ok: true })
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' })
  }
})

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  const token = req.cookies['refresh_token']
  if (token) {
    await prisma.refreshToken.deleteMany({ where: { token } })
  }
  res
    .clearCookie('access_token')
    .clearCookie('refresh_token')
    .json({ ok: true })
})

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: res.locals.userId },
    select: { id: true, email: true, name: true },
  })
  if (!user) {
    res.status(404).json({ error: 'User not found' })
    return
  }
  res.json(user)
})

export default router
