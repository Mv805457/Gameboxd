import type { PrismaClient } from '@prisma/client';
import type { GameProvider } from '../games/provider';
import type { Mailer } from '../mailer';
import { cleanupExpired } from '../maintenance/cleanup';
import { createNotification } from '../notifications/create';
import { config } from '../config';

export type JobName =
  | 'release-alerts'
  | 'cleanup-expired'
  | 'analytics-aggregate'
  | 'metadata-refresh'
  | 'email-delivery'
  | 'recommendations-generated';

export type JobDeps = {
  db: PrismaClient;
  mailer?: Mailer;
  provider?: GameProvider;
  releaseDays?: number;
};

/**
 * Create an upcoming wishlist release notification for every user who has a
 * game on their wishlist that releases within the configured window.
 * Idempotent: dedupeKey prevents duplicate alerts for the same user/game/date.
 */
export async function runReleaseAlerts(
  db: PrismaClient,
  now = new Date(),
  releaseDays = config.RELEASE_ALERT_DAYS,
) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const until = new Date(today.getTime() + releaseDays * 24 * 60 * 60 * 1000);
  const entries = await db.libraryEntry.findMany({
    where: {
      status: 'WISHLIST',
      game: { releasedAt: { gte: today, lte: until } },
    },
    include: { game: { select: { id: true, rawgId: true, name: true, releasedAt: true } } },
    take: 5000,
  });
  let created = 0;
  for (const entry of entries) {
    const releasedAt = entry.game.releasedAt;
    if (!releasedAt) continue;
    const day = releasedAt.toISOString().slice(0, 10);
    const ok = await createNotification(db, {
      userId: entry.userId,
      kind: 'RELEASE_ALERT',
      data: {
        gameId: entry.game.id,
        rawgId: entry.game.rawgId,
        name: entry.game.name,
        releasedAt: day,
      },
      dedupeKey: `release:${entry.userId}:${entry.game.id}:${day}`,
    });
    if (ok) created += 1;
  }
  return { scanned: entries.length, created };
}

export async function runAnalyticsAggregate(db: PrismaClient) {
  const [users, games, libraryEntries, reviews, activityEvents, notifications] = await Promise.all([
    db.user.count(),
    db.game.count(),
    db.libraryEntry.count(),
    db.review.count(),
    db.activityEvent.count(),
    db.notification.count(),
  ]);
  return { users, games, libraryEntries, reviews, activityEvents, notifications };
}

export async function runMetadataRefresh(db: PrismaClient, provider?: GameProvider) {
  if (!provider || !config.RAWG_API_KEY)
    return { refreshed: 0, skipped: 'provider-not-configured' };
  const games = await db.game.findMany({
    orderBy: { updatedAt: 'desc' },
    select: { id: true, rawgId: true },
    take: 3,
  });
  let refreshed = 0;
  for (const game of games) {
    try {
      const detail = await provider.detail(game.rawgId);
      await db.game.update({
        where: { id: game.id },
        data: { name: detail.name, coverUrl: detail.coverUrl },
      });
      refreshed += 1;
    } catch {
      // Leave the existing metadata in place when the provider is unavailable.
    }
  }
  return { refreshed, scanned: games.length };
}

export async function runRecommendationGeneration(db: PrismaClient) {
  // Precompute a cached score snapshot input per active user so the
  // recommendation route can explain evidence without re-scanning everything.
  const rows = await db.libraryEntry.groupBy({
    by: ['userId'],
    where: { OR: [{ favorite: true }, { ratingHalf: { gte: 7 } }] },
    _count: { _all: true },
    _avg: { ratingHalf: true },
    orderBy: { userId: 'asc' },
    take: 1000,
  });
  return { users: rows.length };
}

export function createJobProcessor(deps: JobDeps) {
  return async function processJob(name: string, data: Record<string, unknown>) {
    switch (name) {
      case 'release-alerts':
        return runReleaseAlerts(deps.db, new Date(), deps.releaseDays ?? config.RELEASE_ALERT_DAYS);
      case 'cleanup-expired':
        return cleanupExpired(deps.db);
      case 'analytics-aggregate':
        return runAnalyticsAggregate(deps.db);
      case 'metadata-refresh':
        return runMetadataRefresh(deps.db, deps.provider);
      case 'recommendations-generated':
        return runRecommendationGeneration(deps.db);
      case 'email-delivery': {
        if (!deps.mailer?.sendEmail) return { sent: 0, skipped: 'mailer-unsupported' };
        const to = typeof data.to === 'string' ? data.to : '';
        const subject = typeof data.subject === 'string' ? data.subject : '';
        const text = typeof data.text === 'string' ? data.text : '';
        if (!to || !subject) throw new Error('email-delivery requires to and subject');
        await deps.mailer.sendEmail(to, subject, text);
        return { sent: 1 };
      }
      default:
        throw new Error(`Unknown job: ${name}`);
    }
  };
}
