import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { Mailer } from '../mailer';
import { AppError } from '../errors';
import { hashPassword, newToken, signAccessToken, tokenDigest, verifyPassword } from '../security';
import { realtimeEvents } from '../realtime/events';

const day = 24 * 60 * 60 * 1000;
const sessionLifetime = 30 * day;
const emailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(30)
  .regex(/^[a-zA-Z0-9_]+$/, 'Use letters, numbers, and underscores.')
  .transform((value) => value.toLowerCase());
const passwordSchema = z.string().min(12).max(128);

export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
});
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const emailOnlySchema = z.object({ email: emailSchema });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const resetSchema = tokenSchema.extend({ password: passwordSchema });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: passwordSchema,
});
export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128).optional(),
  reauthToken: z.string().min(20).max(200).optional(),
});
export const usernameQuerySchema = z.object({ username: usernameSchema });

type UserView = {
  id: string;
  username: string;
  displayName: string | null;
  email: string;
  role: string;
  passwordHash?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  favoriteGenres?: string[];
  favoritePlatforms?: string[];
};
const publicUser = (user: UserView) => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName,
  email: user.email,
  role: user.role,
  avatarUrl: user.avatarUrl ?? null,
  bannerUrl: user.bannerUrl ?? null,
  favoriteGenres: user.favoriteGenres ?? [],
  favoritePlatforms: user.favoritePlatforms ?? [],
  hasPassword: Boolean(user.passwordHash),
});
let dummyHash: Promise<string> | undefined;

export function createAuthService(db: PrismaClient, mailer: Mailer) {
  async function register(input: z.infer<typeof registerSchema>) {
    const passwordHash = await hashPassword(input.password);
    const token = newToken();
    await db.user.create({
      data: {
        email: input.email,
        username: input.username,
        passwordHash,
        actionTokens: {
          create: {
            digest: tokenDigest(token),
            purpose: 'VERIFY_EMAIL',
            expiresAt: new Date(Date.now() + day),
          },
        },
      },
    });
    await mailer.sendVerification(input.email, token);
  }

  async function sendAction(email: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD') {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || user.suspendedAt || (purpose === 'VERIFY_EMAIL' && user.emailVerifiedAt)) return;
    const token = newToken();
    await db.actionToken.create({
      data: {
        userId: user.id,
        purpose,
        digest: tokenDigest(token),
        expiresAt: new Date(Date.now() + (purpose === 'VERIFY_EMAIL' ? day : 60 * 60 * 1000)),
      },
    });
    if (purpose === 'VERIFY_EMAIL') await mailer.sendVerification(email, token);
    else await mailer.sendPasswordReset(email, token);
  }

  async function verifyEmail(token: string) {
    const digest = tokenDigest(token);
    await db.$transaction(async (tx) => {
      const action = await tx.actionToken.findUnique({ where: { digest } });
      if (!action || action.purpose !== 'VERIFY_EMAIL')
        throw new AppError(400, 'INVALID_TOKEN', 'This link is invalid or expired.');
      const used = await tx.actionToken.updateMany({
        where: { id: action.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (used.count !== 1)
        throw new AppError(400, 'INVALID_TOKEN', 'This link is invalid or expired.');
      await tx.user.update({ where: { id: action.userId }, data: { emailVerifiedAt: new Date() } });
      await tx.actionToken.updateMany({
        where: { userId: action.userId, purpose: 'VERIFY_EMAIL', usedAt: null },
        data: { usedAt: new Date() },
      });
    });
  }

  async function resetPassword(token: string, password: string) {
    const passwordHash = await hashPassword(password);
    const userId = await db.$transaction(async (tx) => {
      const action = await tx.actionToken.findUnique({ where: { digest: tokenDigest(token) } });
      if (!action || action.purpose !== 'RESET_PASSWORD')
        throw new AppError(400, 'INVALID_TOKEN', 'This link is invalid or expired.');
      const used = await tx.actionToken.updateMany({
        where: { id: action.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (used.count !== 1)
        throw new AppError(400, 'INVALID_TOKEN', 'This link is invalid or expired.');
      await tx.user.update({ where: { id: action.userId }, data: { passwordHash } });
      await tx.session.updateMany({
        where: { userId: action.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.actionToken.updateMany({
        where: { userId: action.userId, purpose: 'RESET_PASSWORD', usedAt: null },
        data: { usedAt: new Date() },
      });
      return action.userId;
    });
    realtimeEvents.emit('user-sessions-revoked', userId);
  }

  async function login(input: z.infer<typeof loginSchema>, userAgent?: string) {
    const user = await db.user.findUnique({ where: { email: input.email } });
    dummyHash ??= hashPassword('not-a-real-user-password');
    const valid = await verifyPassword(user?.passwordHash ?? (await dummyHash), input.password);
    if (!user || !valid || user.suspendedAt)
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    if (!user.emailVerifiedAt)
      throw new AppError(403, 'EMAIL_UNVERIFIED', 'Verify your email before signing in.');
    const refresh = newToken();
    const expiresAt = new Date(Date.now() + sessionLifetime);
    const session = await db.session.create({
      data: {
        userId: user.id,
        expiresAt,
        userAgent: userAgent?.slice(0, 256),
        refreshTokens: { create: { digest: tokenDigest(refresh), expiresAt } },
      },
    });
    return { user: publicUser(user), accessToken: signAccessToken(user.id, session.id), refresh };
  }

  async function refresh(raw: string) {
    const nextToken = newToken();
    const result = await db.$transaction(async (tx) => {
      const existing = await tx.refreshToken.findUnique({
        where: { digest: tokenDigest(raw) },
        include: { session: { include: { user: true } } },
      });
      if (!existing) return { kind: 'invalid' } as const;
      const session = existing.session;
      if (existing.consumedAt) {
        await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        return { kind: 'reused', sessionId: session.id } as const;
      }
      if (
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        existing.expiresAt <= new Date() ||
        session.user.suspendedAt ||
        !session.user.emailVerifiedAt
      )
        return { kind: 'invalid' } as const;
      const consumed = await tx.refreshToken.updateMany({
        where: { id: existing.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) {
        await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        return { kind: 'reused', sessionId: session.id } as const;
      }
      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          digest: tokenDigest(nextToken),
          expiresAt: session.expiresAt,
        },
      });
      return { kind: 'ok', user: session.user, sessionId: session.id } as const;
    });
    if (result.kind === 'reused') realtimeEvents.emit('session-revoked', result.sessionId);
    if (result.kind !== 'ok')
      throw new AppError(401, 'UNAUTHENTICATED', 'Your session has expired. Please sign in again.');
    return {
      user: publicUser(result.user),
      accessToken: signAccessToken(result.user.id, result.sessionId),
      refresh: nextToken,
    };
  }

  async function logout(raw?: string) {
    if (!raw) return;
    const token = await db.refreshToken.findUnique({ where: { digest: tokenDigest(raw) } });
    if (token) {
      await db.session.updateMany({
        where: { id: token.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      realtimeEvents.emit('session-revoked', token.sessionId);
    }
  }

  async function changePassword(
    userId: string,
    currentSessionId: string,
    input: z.infer<typeof changePasswordSchema>,
  ) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Account not found.');
    if (user.passwordHash) {
      if (
        !input.currentPassword ||
        !(await verifyPassword(user.passwordHash, input.currentPassword))
      ) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
      }
    }
    const passwordHash = await hashPassword(input.newPassword);
    const revokedSessions = await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      const others = await tx.session.findMany({
        where: { userId, id: { not: currentSessionId }, revokedAt: null },
        select: { id: true },
      });
      if (others.length) {
        await tx.session.updateMany({
          where: { id: { in: others.map((s) => s.id) } },
          data: { revokedAt: new Date() },
        });
      }
      return others.map((s) => s.id);
    });
    for (const sid of revokedSessions) realtimeEvents.emit('session-revoked', sid);
  }

  async function deleteAccount(userId: string, input: z.infer<typeof deleteAccountSchema>) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Account not found.');
    if (user.passwordHash) {
      if (!input.password || !(await verifyPassword(user.passwordHash, input.password))) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Password is incorrect.');
      }
    } else {
      if (!input.reauthToken)
        throw new AppError(
          401,
          'REAUTH_REQUIRED',
          'Re-authenticate with your sign-in provider before deleting this account.',
        );
      const action = await db.actionToken.findUnique({
        where: { digest: tokenDigest(input.reauthToken) },
      });
      if (
        !action ||
        action.userId !== userId ||
        action.purpose !== 'REAUTH_DELETE' ||
        action.usedAt ||
        action.expiresAt <= new Date()
      )
        throw new AppError(
          401,
          'REAUTH_REQUIRED',
          'Re-authentication expired. Please verify again.',
        );
      const consumed = await db.actionToken.updateMany({
        where: { id: action.id, userId, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1)
        throw new AppError(
          401,
          'REAUTH_REQUIRED',
          'Re-authentication expired. Please verify again.',
        );
    }
    await db.user.delete({ where: { id: userId } });
    realtimeEvents.emit('user-sessions-revoked', userId);
  }

  return {
    register,
    sendAction,
    verifyEmail,
    resetPassword,
    login,
    refresh,
    logout,
    changePassword,
    deleteAccount,
  };
}
