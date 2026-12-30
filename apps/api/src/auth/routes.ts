import { Router, type CookieOptions } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { config } from '../config';
import type { Mailer } from '../mailer';
import { requireAuth } from '../security';
import { AppError } from '../errors';
import {
  createAuthService,
  changePasswordSchema,
  deleteAccountSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetSchema,
  tokenSchema,
  usernameQuerySchema,
} from './service';
import { realtimeEvents } from '../realtime/events';

const cookieName = 'gamelog_refresh';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
};
const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  role: true,
} as const;

export function authRoutes(db: PrismaClient, mailer: Mailer) {
  const router = Router();
  const auth = createAuthService(db, mailer);

  router.get('/username-available', async (req, res) => {
    const { username } = usernameQuerySchema.parse(req.query);
    const user = await db.user.findUnique({ where: { username }, select: { id: true } });
    res.json({ data: { available: !user } });
  });
  router.post('/register', async (req, res) => {
    await auth.register(registerSchema.parse(req.body));
    res.status(201).json({ data: { message: 'Check your email for a verification link.' } });
  });
  router.post('/verify-email', async (req, res) => {
    await auth.verifyEmail(tokenSchema.parse(req.body).token);
    res.json({ data: { message: 'Email verified. You can now sign in.' } });
  });
  router.post('/resend-verification', async (req, res) => {
    await auth.sendAction(emailOnlySchema.parse(req.body).email, 'VERIFY_EMAIL');
    res.json({ data: { message: 'If the account needs verification, an email has been sent.' } });
  });
  router.post('/forgot-password', async (req, res) => {
    await auth.sendAction(emailOnlySchema.parse(req.body).email, 'RESET_PASSWORD');
    res.json({ data: { message: 'If the account exists, a reset email has been sent.' } });
  });
  router.post('/reset-password', async (req, res) => {
    const input = resetSchema.parse(req.body);
    await auth.resetPassword(input.token, input.password);
    res.json({ data: { message: 'Password changed. Please sign in.' } });
  });
  router.post('/login', async (req, res) => {
    const result = await auth.login(loginSchema.parse(req.body), req.get('user-agent'));
    res.cookie(cookieName, result.refresh, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.json({ data: { user: result.user, accessToken: result.accessToken } });
  });
  router.post('/refresh', async (req, res) => {
    const raw = req.cookies?.[cookieName];
    if (typeof raw !== 'string') throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in.');
    const result = await auth.refresh(raw);
    res.cookie(cookieName, result.refresh, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.json({ data: { user: result.user, accessToken: result.accessToken } });
  });
  router.post('/logout', async (req, res) => {
    const raw = req.cookies?.[cookieName];
    await auth.logout(typeof raw === 'string' ? raw : undefined);
    res.clearCookie(cookieName, cookieOptions);
    res.status(204).end();
  });
  router.post('/logout-all', requireAuth(db), async (req, res) => {
    await db.session.updateMany({
      where: { userId: req.auth!.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    realtimeEvents.emit('user-sessions-revoked', req.auth!.userId);
    res.clearCookie(cookieName, cookieOptions);
    res.status(204).end();
  });
  router.get('/me', requireAuth(db), async (req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: publicUserSelect,
    });
    res.json({ data: user });
  });
  router.post('/change-password', requireAuth(db), async (req, res) => {
    await auth.changePassword(
      req.auth!.userId,
      req.auth!.sessionId,
      changePasswordSchema.parse(req.body),
    );
    res.json({ data: { message: 'Password updated. Other devices have been signed out.' } });
  });
  router.get('/sessions', requireAuth(db), async (req, res) => {
    const sessions = await db.session.findMany({
      where: { userId: req.auth!.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ data: sessions.map((s) => ({ ...s, isCurrent: s.id === req.auth!.sessionId })) });
  });
  router.delete('/sessions/:id', requireAuth(db), async (req, res) => {
    const id = z.string().min(1).max(100).parse(req.params.id);
    const revoked = await db.session.updateMany({
      where: { id, userId: req.auth!.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!revoked.count) throw new AppError(404, 'NOT_FOUND', 'Active session not found.');
    realtimeEvents.emit('session-revoked', id);
    if (id === req.auth!.sessionId) res.clearCookie(cookieName, cookieOptions);
    res.status(204).end();
  });
  router.delete('/me', requireAuth(db), async (req, res) => {
    const { password } = deleteAccountSchema.parse(req.body);
    await auth.deleteAccount(req.auth!.userId, password);
    res.clearCookie(cookieName, cookieOptions);
    res.status(204).end();
  });
  return router;
}
