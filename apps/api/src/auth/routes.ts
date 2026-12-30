import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config';
import type { Mailer } from '../mailer';
import { requireAuth } from '../security';
import { AppError } from '../errors';
import { newToken, tokenDigest } from '../security';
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
import {
  refreshCookieName,
  refreshCookieOptions,
  oauthStateCookieName,
  oauthStateCookieOptions,
  reauthCookieName,
  reauthCookieOptions,
} from './cookies';
import {
  createOAuthClient,
  type OAuthClient,
  type OAuthMode,
  type OAuthProviderName,
} from './oauth';

const providers = ['google', 'github'] as const;
const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  role: true,
  avatarUrl: true,
  bannerUrl: true,
  favoriteGenres: true,
  favoritePlatforms: true,
  passwordHash: true,
} as const;

export type AuthOptions = { oauth?: OAuthClient };

export function authRoutes(db: PrismaClient, mailer: Mailer, options: AuthOptions = {}) {
  const router = Router();
  const auth = createAuthService(db, mailer);
  const oauth = options.oauth ?? createOAuthClient();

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
    res.cookie(refreshCookieName, result.refresh, {
      ...refreshCookieOptions,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.json({ data: { user: result.user, accessToken: result.accessToken } });
  });
  router.post('/refresh', async (req, res) => {
    const raw = req.cookies?.[refreshCookieName];
    if (typeof raw !== 'string') throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in.');
    const result = await auth.refresh(raw);
    res.cookie(refreshCookieName, result.refresh, {
      ...refreshCookieOptions,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.json({ data: { user: result.user, accessToken: result.accessToken } });
  });
  router.post('/logout', async (req, res) => {
    const raw = req.cookies?.[refreshCookieName];
    await auth.logout(typeof raw === 'string' ? raw : undefined);
    res.clearCookie(refreshCookieName, refreshCookieOptions);
    res.status(204).end();
  });
  router.post('/logout-all', requireAuth(db), async (req, res) => {
    await db.session.updateMany({
      where: { userId: req.auth!.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    realtimeEvents.emit('user-sessions-revoked', req.auth!.userId);
    res.clearCookie(refreshCookieName, refreshCookieOptions);
    res.status(204).end();
  });
  router.get('/me', requireAuth(db), async (req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.auth!.userId },
      select: {
        ...publicUserSelect,
        oauthAccounts: { select: { provider: true } },
      },
    });
    const { passwordHash, oauthAccounts, ...rest } = user;
    res.json({
      data: {
        ...rest,
        hasPassword: Boolean(passwordHash),
        oauthProviders: oauthAccounts.map((account) => account.provider),
      },
    });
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
    if (id === req.auth!.sessionId) res.clearCookie(refreshCookieName, refreshCookieOptions);
    res.status(204).end();
  });
  router.delete('/me', requireAuth(db), async (req, res) => {
    const input = deleteAccountSchema.parse(req.body ?? {});
    const cookieReauth = req.cookies?.[reauthCookieName];
    await auth.deleteAccount(req.auth!.userId, {
      password: input.password,
      reauthToken:
        input.reauthToken ?? (typeof cookieReauth === 'string' ? cookieReauth : undefined),
    });
    res.clearCookie(refreshCookieName, refreshCookieOptions);
    res.clearCookie(reauthCookieName, reauthCookieOptions);
    res.status(204).end();
  });

  // ---- OAuth: Google and GitHub -------------------------------------------
  function redirectUri(provider: OAuthProviderName) {
    return `${config.WEB_ORIGIN}/api/v1/auth/oauth/${provider}/callback`;
  }

  function signState(provider: OAuthProviderName, mode: OAuthMode, userId?: string) {
    const nonce = randomBytes(16).toString('base64url');
    const state = jwt.sign({ provider, mode, userId, nonce }, config.ACCESS_TOKEN_SECRET, {
      expiresIn: '10m',
      issuer: 'gamelog',
      audience: 'gamelog-oauth',
    });
    return { state, nonce };
  }

  function verifyState(raw: string): {
    provider: OAuthProviderName;
    mode: OAuthMode;
    userId?: string;
    nonce: string;
  } {
    try {
      const payload = jwt.verify(raw, config.ACCESS_TOKEN_SECRET, {
        algorithms: ['HS256'],
        issuer: 'gamelog',
        audience: 'gamelog-oauth',
      }) as jwt.JwtPayload;
      if (
        typeof payload !== 'object' ||
        !providers.includes(payload.provider) ||
        !['login', 'link', 'reauth'].includes(payload.mode) ||
        typeof payload.nonce !== 'string'
      )
        throw new Error('Invalid OAuth state');
      return {
        provider: payload.provider,
        mode: payload.mode as OAuthMode,
        userId: typeof payload.userId === 'string' ? payload.userId : undefined,
        nonce: payload.nonce,
      };
    } catch {
      throw new AppError(
        400,
        'INVALID_OAUTH_STATE',
        'The sign-in request expired. Please try again.',
      );
    }
  }

  async function availableUsername(base: string) {
    const cleaned = base
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 26)
      .padEnd(3, '_');
    for (let attempt = 0; attempt < 30; attempt++) {
      const candidate = attempt === 0 ? cleaned : `${cleaned}_${attempt}`.slice(0, 30);
      const exists = await db.user.findUnique({
        where: { username: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    return `${cleaned.slice(0, 20)}_${randomBytes(3).toString('hex')}`;
  }

  router.get('/oauth/providers', (_req, res) => {
    res.json({
      data: {
        google: oauth.configured('google'),
        github: oauth.configured('github'),
      },
    });
  });

  router.get('/oauth/:provider/start', (req, res) => {
    const provider = z.enum(providers).parse(req.params.provider);
    if (!oauth.configured(provider))
      throw new AppError(503, 'OAUTH_NOT_CONFIGURED', 'This sign-in provider is not configured.');
    const { state, nonce } = signState(provider, 'login');
    res.cookie(oauthStateCookieName, nonce, oauthStateCookieOptions);
    res.redirect(oauth.buildAuthorizeUrl(provider, state, redirectUri(provider)));
  });

  router.post('/oauth/:provider/start', requireAuth(db), async (req, res) => {
    const provider = z.enum(providers).parse(req.params.provider);
    const { mode } = z
      .object({ mode: z.enum(['link', 'reauth']).default('link') })
      .parse(req.body ?? {});
    if (!oauth.configured(provider))
      throw new AppError(503, 'OAUTH_NOT_CONFIGURED', 'This sign-in provider is not configured.');
    const { state, nonce } = signState(provider, mode, req.auth!.userId);
    res.cookie(oauthStateCookieName, nonce, oauthStateCookieOptions);
    res.json({ data: { url: oauth.buildAuthorizeUrl(provider, state, redirectUri(provider)) } });
  });

  router.get('/oauth/:provider/callback', async (req, res) => {
    const provider = z.enum(providers).parse(req.params.provider);
    let state: ReturnType<typeof verifyState> | undefined;
    const fail = (code: string) => {
      const target = state?.mode === 'login' || !state ? '/login' : '/settings';
      res.redirect(`${config.WEB_ORIGIN}${target}?oauth=error&code=${encodeURIComponent(code)}`);
    };
    try {
      const query = z
        .object({
          code: z.string().min(1).max(500).optional(),
          state: z.string().min(10).max(2000),
          error: z.string().optional(),
        })
        .parse(req.query);
      state = verifyState(query.state);
      const cookieNonce = req.cookies?.[oauthStateCookieName];
      res.clearCookie(oauthStateCookieName, oauthStateCookieOptions);
      if (state.provider !== provider || query.error || !query.code) return fail('OAUTH_CANCELLED');
      if (typeof cookieNonce !== 'string' || cookieNonce !== state.nonce)
        return fail('INVALID_OAUTH_STATE');
      const profile = await oauth.exchange(provider, query.code, redirectUri(provider));

      if (state.mode === 'reauth') {
        if (!state.userId) return fail('INVALID_OAUTH_STATE');
        const account = await db.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: { provider, providerAccountId: profile.providerAccountId },
          },
        });
        const user = await db.user.findUnique({ where: { id: state.userId } });
        if (!account || account.userId !== state.userId || !user || user.suspendedAt)
          return fail('OAUTH_MISMATCH');
        const raw = newToken();
        await db.actionToken.create({
          data: {
            userId: user.id,
            purpose: 'REAUTH_DELETE',
            digest: tokenDigest(raw),
            expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          },
        });
        res.cookie(reauthCookieName, raw, reauthCookieCookieOptions());
        return res.redirect(`${config.WEB_ORIGIN}/settings?reauth=complete`);
      }

      if (state.mode === 'link') {
        if (!state.userId) return fail('INVALID_OAUTH_STATE');
        const existing = await db.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: { provider, providerAccountId: profile.providerAccountId },
          },
        });
        if (existing && existing.userId !== state.userId) return fail('ACCOUNT_ALREADY_LINKED');
        if (!existing) {
          const sameProvider = await db.oAuthAccount.findFirst({
            where: { userId: state.userId, provider },
          });
          if (sameProvider) return fail('PROVIDER_ALREADY_LINKED');
          await db.oAuthAccount.create({
            data: {
              userId: state.userId,
              provider,
              providerAccountId: profile.providerAccountId,
              email: profile.email,
            },
          });
        }
        return res.redirect(`${config.WEB_ORIGIN}/settings?linked=${provider}`);
      }

      // mode === 'login'
      let account = await db.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: { provider, providerAccountId: profile.providerAccountId },
        },
        include: { user: true },
      });
      let user = account?.user ?? null;
      if (!user) {
        if (!profile.email) return fail('OAUTH_EMAIL_REQUIRED');
        if (!profile.emailVerified) return fail('OAUTH_EMAIL_UNVERIFIED');
        const byEmail = await db.user.findUnique({ where: { email: profile.email } });
        if (byEmail) return fail('ACCOUNT_EXISTS_LINK_REQUIRED');
        const username = await availableUsername(
          profile.username ?? profile.email.split('@')[0] ?? 'player',
        );
        const created = await db.user.create({
          data: {
            email: profile.email,
            username,
            passwordHash: null,
            emailVerifiedAt: new Date(),
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl,
            oauthAccounts: {
              create: {
                provider,
                providerAccountId: profile.providerAccountId,
                email: profile.email,
              },
            },
          },
        });
        user = created;
        account = await db.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: { provider, providerAccountId: profile.providerAccountId },
          },
          include: { user: true },
        });
      } else if (user.suspendedAt) {
        return fail('ACCOUNT_SUSPENDED');
      }
      if (!user.emailVerifiedAt)
        user = await db.user.update({
          where: { id: user.id },
          data: { emailVerifiedAt: new Date() },
        });
      const refresh = newToken();
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.session.create({
        data: {
          userId: user.id,
          expiresAt,
          userAgent: req.get('user-agent')?.slice(0, 256),
          refreshTokens: { create: { digest: tokenDigest(refresh), expiresAt } },
        },
      });
      res.cookie(refreshCookieName, refresh, {
        ...refreshCookieOptions,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
      return res.redirect(`${config.WEB_ORIGIN}/login?oauth=success`);
    } catch (error) {
      if (error instanceof AppError) return fail(error.code);
      req.log?.error({ err: error }, 'OAuth callback failed');
      return fail('OAUTH_FAILED');
    }
  });

  return router;
}

function reauthCookieCookieOptions() {
  return reauthCookieOptions;
}
