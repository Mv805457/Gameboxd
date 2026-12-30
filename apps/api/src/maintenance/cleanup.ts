import type { PrismaClient } from '@prisma/client';

/**
 * Idempotent maintenance operation: prune expired sessions, consumed/expired
 * refresh tokens, and expired/used one-time action tokens. Safe to run
 * repeatedly or concurrently.
 */
export async function cleanupExpired(db: PrismaClient, now = new Date()) {
  const retentionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [sessions, tokens, actions] = await db.$transaction([
    db.session.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: retentionCutoff } }] },
    }),
    db.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { consumedAt: { lt: retentionCutoff } }] },
    }),
    db.actionToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { lt: retentionCutoff } }] },
    }),
  ]);
  return {
    deletedSessions: sessions.count,
    deletedRefreshTokens: tokens.count,
    deletedActionTokens: actions.count,
  };
}
