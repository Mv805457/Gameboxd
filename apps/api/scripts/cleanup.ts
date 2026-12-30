import { PrismaClient } from '@prisma/client';
import pino from 'pino';
import { cleanupExpired } from '../src/maintenance/cleanup';

const logger = pino({ name: 'gamelog-cleanup' });

/**
 * Scheduled maintenance entry point. Safe to run on a schedule (cron, Render
 * Cron Job, GitHub Actions) without keeping a paid always-on worker running.
 */
async function main() {
  const db = new PrismaClient();
  try {
    const result = await cleanupExpired(db);
    logger.info(result, 'Cleanup job completed');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  logger.error({ err: error }, 'Cleanup job failed');
  process.exit(1);
});
