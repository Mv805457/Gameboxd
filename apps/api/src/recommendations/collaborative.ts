import type { PrismaClient } from '@prisma/client';

/**
 * Lightweight user-based collaborative signal. Only activates when at least
 * two other users share a highly rated or favorited game with the viewer.
 * Returns a normalized co-occurrence score per RAWG game id (0..1).
 */
export async function collaborativeScores(
  db: PrismaClient,
  userId: string,
  excludedRawgIds: Set<number>,
): Promise<Map<number, number>> {
  const scores = new Map<number, number>();
  const liked = await db.libraryEntry.findMany({
    where: {
      userId,
      OR: [{ favorite: true }, { ratingHalf: { gte: 7 } }],
    },
    select: { gameId: true },
    take: 100,
  });
  if (!liked.length) return scores;
  const gameIds = liked.map((entry) => entry.gameId);
  const neighbours = await db.libraryEntry.findMany({
    where: {
      userId: { not: userId },
      gameId: { in: gameIds },
      OR: [{ favorite: true }, { ratingHalf: { gte: 7 } }],
      user: {
        suspendedAt: null,
        isPrivate: false,
        blocks: { none: { blockedId: userId } },
        blockedBy: { none: { blockerId: userId } },
      },
    },
    select: { userId: true },
    distinct: ['userId'],
    take: 50,
  });
  if (neighbours.length < 2) return scores;
  const neighbourIds = neighbours.map((row) => row.userId);
  const rows = await db.libraryEntry.findMany({
    where: {
      userId: { in: neighbourIds },
      OR: [{ favorite: true }, { ratingHalf: { gte: 7 } }],
    },
    select: { gameId: true, game: { select: { rawgId: true } } },
    take: 2000,
  });
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (excludedRawgIds.has(row.game.rawgId)) continue;
    counts.set(row.game.rawgId, (counts.get(row.game.rawgId) ?? 0) + 1);
  }
  const max = Math.max(1, ...counts.values());
  for (const [rawgId, count] of counts) scores.set(rawgId, count / max);
  return scores;
}
