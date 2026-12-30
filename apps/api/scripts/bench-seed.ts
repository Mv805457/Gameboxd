import { PrismaClient } from '@prisma/client';

/**
 * Seeds an ISOLATED benchmark database (name must end in `_bench` or contain `bench`).
 * Never point this at a real user database. Sizes: 1,000 users, 5,000 games,
 * 20,000 library entries, 10,000 reviews, 50,000 social interactions.
 */
const url = process.env.BENCH_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('BENCH_DATABASE_URL is required');
const parsed = new URL(url);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !/bench/.test(parsed.pathname)) {
  throw new Error('Benchmark seeding requires a local database whose name contains bench.');
}
const db = new PrismaClient({ datasources: { db: { url } } });
const USERS = 1000;
const GAMES = 5000;
const LIBRARY = 20000;
const REVIEWS = 10000;
const GENRE_COUNT = 10;

async function main() {
  await db.$connect();
  console.log('Clearing benchmark tables...');
  await db.jobRun.deleteMany();
  await db.auditLog.deleteMany();
  await db.report.deleteMany();
  await db.notification.deleteMany();
  await db.activityEvent.deleteMany();
  await db.collectionGame.deleteMany();
  await db.collection.deleteMany();
  await db.reviewLike.deleteMany();
  await db.comment.deleteMany();
  await db.review.deleteMany();
  await db.playSession.deleteMany();
  await db.libraryEntry.deleteMany();
  await db.follow.deleteMany();
  await db.block.deleteMany();
  await db.gameGenre.deleteMany();
  await db.genre.deleteMany();
  await db.game.deleteMany();
  await db.user.deleteMany();

  const genres = Array.from({ length: GENRE_COUNT }, (_, index) => ({
    id: index + 1,
    name: `Benchmark Genre ${index + 1}`,
    slug: `bench-genre-${index + 1}`,
  }));
  await db.genre.createMany({ data: genres });
  console.log(`Inserting ${USERS} users...`);
  await db.user.createMany({
    data: Array.from({ length: USERS }, (_, index) => ({
      id: `bu${index + 1}`,
      email: `bench${index + 1}@bench.test`,
      username: `bench_${index + 1}`,
      passwordHash: 'benchmark-placeholder-not-a-real-hash',
      emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    })),
  });
  const sessions = Array.from({ length: 5 }, (_, index) => ({
    id: `bs${index + 1}`,
    userId: `bu${index + 1}`,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  }));
  await db.session.createMany({ data: sessions });

  console.log(`Inserting ${GAMES} games and genres...`);
  const gameRows = Array.from({ length: GAMES }, (_, index) => ({
    id: `bg${index + 1}`,
    rawgId: 900000 + index + 1,
    name: `Benchmark Game ${index + 1}`,
    slug: `benchmark-game-${index + 1}`,
    coverUrl: null,
    releasedAt: new Date(Date.UTC(2000 + (index % 26), index % 12, (index % 28) + 1)),
  }));
  await db.game.createMany({ data: gameRows });
  const gameGenres: { gameId: string; genreId: number }[] = [];
  for (let i = 0; i < GAMES; i++) {
    const first = (i % GENRE_COUNT) + 1;
    const second = ((i * 7 + 3) % GENRE_COUNT) + 1;
    gameGenres.push({ gameId: `bg${i + 1}`, genreId: first });
    if (second !== first) gameGenres.push({ gameId: `bg${i + 1}`, genreId: second });
  }
  await db.gameGenre.createMany({ data: gameGenres });
  console.log(`Created ${gameGenres.length} game-genre rows`);

  console.log(`Inserting ${LIBRARY} library entries...`);
  const statuses = [
    'WISHLIST',
    'PLANNED',
    'PLAYING',
    'COMPLETED',
    'ON_HOLD',
    'DROPPED',
    'REPLAY',
  ] as const;
  const visibilities = ['PRIVATE', 'FOLLOWERS', 'PUBLIC'] as const;
  const libraryRows: {
    id: string;
    userId: string;
    gameId: string;
    status: (typeof statuses)[number];
    ratingHalf: number | null;
    favorite: boolean;
    visibility: (typeof visibilities)[number];
    updatedAt: Date;
  }[] = [];
  for (let i = 0; i < LIBRARY; i++) {
    const userIndex = Math.floor(i / (LIBRARY / USERS));
    const gameOffset = 1 + ((i * 37) % GAMES);
    libraryRows.push({
      id: `bl${i + 1}`,
      userId: `bu${userIndex + 1}`,
      gameId: `bg${gameOffset}`,
      status: statuses[i % statuses.length],
      ratingHalf: i % 4 === 0 ? null : 4 + (i % 7),
      favorite: i % 9 === 0,
      visibility: visibilities[i % 3],
      updatedAt: new Date(Date.now() - (i % 5000) * 60000),
    });
  }
  // De-duplicate (userId, gameId) pairs in case the arithmetic overlaps.
  const seenLibrary = new Set<string>();
  const uniqueLibrary = libraryRows.filter((row) => {
    const key = `${row.userId}:${row.gameId}`;
    if (seenLibrary.has(key)) return false;
    seenLibrary.add(key);
    return true;
  });
  for (let i = 0; i < uniqueLibrary.length; i += 5000)
    await db.libraryEntry.createMany({ data: uniqueLibrary.slice(i, i + 5000) });
  console.log(`Inserted ${uniqueLibrary.length} library entries`);

  console.log(`Inserting up to ${REVIEWS} reviews and review likes...`);
  const reviewRows: {
    id: string;
    userId: string;
    gameId: string;
    ratingHalf: number;
    body: string;
    spoiler: boolean;
    createdAt: Date;
  }[] = [];
  // 10 distinct games per user => exactly 10,000 unique (user, game) reviews.
  for (let u = 0; u < USERS; u++) {
    for (let slot = 0; slot < REVIEWS / USERS; slot++) {
      const i = u * (REVIEWS / USERS) + slot;
      const userId = `bu${u + 1}`;
      const gameId = `bg${1 + ((u * 5 + slot * 431) % GAMES)}`;
      reviewRows.push({
        id: `br${i + 1}`,
        userId,
        gameId,
        ratingHalf: 1 + (i % 10),
        body: `Synthetic benchmark review number ${i + 1}.`,
        spoiler: i % 11 === 0,
        createdAt: new Date(Date.now() - (i % 3000) * 60000),
      });
    }
  }
  for (let i = 0; i < reviewRows.length; i += 5000)
    await db.review.createMany({ data: reviewRows.slice(i, i + 5000) });

  const likeRows: { userId: string; reviewId: string }[] = [];
  for (let i = 0; i < reviewRows.length; i++) {
    for (let k = 1; k <= 3; k++) {
      const liker = (((i % USERS) + k * 7) % USERS) + 1;
      const owner = (i % USERS) + 1;
      likeRows.push({
        userId: `bu${liker === owner ? (liker % USERS) + 1 : liker}`,
        reviewId: `br${i + 1}`,
      });
    }
  }
  for (let i = 0; i < likeRows.length; i += 5000)
    await db.reviewLike.createMany({ data: likeRows.slice(i, i + 5000), skipDuplicates: true });

  console.log(
    'Inserting 20,000 follows (30,000 likes + 20,000 follows = 50,000 social interactions)...',
  );
  const followRows: { followerId: string; followedId: string; status: 'ACCEPTED' }[] = [];
  // 20 distinct follows per user => exactly 20,000 unique pairs.
  for (let u = 0; u < USERS; u++) {
    for (let slot = 0; slot < 20; slot++) {
      const follower = u + 1;
      const followed = ((u + 1 + slot * 37) % USERS) + 1;
      followRows.push({
        followerId: `bu${follower}`,
        followedId: `bu${followed}`,
        status: 'ACCEPTED',
      });
    }
  }
  for (let i = 0; i < followRows.length; i += 5000)
    await db.follow.createMany({ data: followRows.slice(i, i + 5000), skipDuplicates: true });

  console.log('Inserting 5,000 activity feed events...');
  const activityRows = uniqueLibrary.slice(0, 5000).map((entry, index) => ({
    userId: entry.userId,
    entryId: entry.id,
    kind: index % 2 === 0 ? 'GAME_STARTED' : 'GAME_COMPLETED',
    data: {},
    visibility: 'PUBLIC' as const,
  }));
  for (let i = 0; i < activityRows.length; i += 5000)
    await db.activityEvent.createMany({ data: activityRows.slice(i, i + 5000) });

  const counts = {
    users: await db.user.count(),
    games: await db.game.count(),
    libraryEntries: await db.libraryEntry.count(),
    reviews: await db.review.count(),
    reviewLikes: await db.reviewLike.count(),
    follows: await db.follow.count(),
    activityEvents: await db.activityEvent.count(),
  };
  console.log(JSON.stringify({ database: parsed.pathname, counts }, null, 2));
  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
