import { PrismaClient } from '@prisma/client';
import pino from 'pino';

const logger = pino({ name: 'gamelog-cleanup' });

/**
 * Idempotent maintenance job that prunes expired sessions, consumed/expired
 * refresh tokens, and expired/used one-time action tokens. Safe to run on a
 * schedule (cron, Render Cron Job, GitHub Actions) without keeping a paid
 * always-on worker dyno running.
 */
async function main() {
  const db = new PrismaClient();
  const now = new Date();
  const retentionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  try {
    const [sessions, tokens, actions] = await db.$transaction([
      db.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { revokedAt: { lt: retentionCutoff } },
          ],
        },
      }),
      db.refreshToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { consumedAt: { lt: retentionCutoff } },
          ],
        },
      }),
      db.actionToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { usedAt: { lt: retentionCutoff } },
          ],
        },
      }),
    ]);
    logger.info(
      { deletedSessions: sessions.count, deletedRefreshTokens: tokens.count, deletedActionTokens: actions.count },
      'Cleanup job completed',
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  logger.error({ err: error }, 'Cleanup job failed');
  process.exit(1);
});
