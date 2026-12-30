import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

/**
 * Seeds a deterministic demo account in the local TEST database for the visual
 * audit and README screenshots. Refuses to run against non-local or non-test DBs.
 */
const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
const parsed = new URL(url);
if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
  throw new Error('Visual seed requires a local *_test database.');
}
const db = new PrismaClient({ datasources: { db: { url } } });
const demoEmail = 'demo.visual@gamelog.test';
const peerEmail = 'peer.visual@gamelog.test';
const password = 'visual-audit-password-123';
const rawgId = 999000001;

async function main() {
  await db.$connect();
  await db.user.deleteMany({
    where: {
      OR: [
        { email: { in: [demoEmail, peerEmail] } },
        { username: { in: ['demo_player', 'pixel_peer'] } },
      ],
    },
  });
  await db.game.deleteMany({ where: { rawgId } });
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const demo = await db.user.create({
    data: {
      email: demoEmail,
      username: 'demo_player',
      displayName: 'Demo Player',
      passwordHash,
      emailVerifiedAt: new Date(),
      role: 'ADMIN',
      bio: 'Collecting stories across every console I can find. Currently lost in a long RPG.',
      favoriteGenres: ['adventure', 'rpg'],
      favoritePlatforms: ['PC', 'Switch'],
    },
  });
  const peer = await db.user.create({
    data: {
      email: peerEmail,
      username: 'pixel_peer',
      displayName: 'Pixel Peer',
      passwordHash,
      emailVerifiedAt: new Date(),
      bio: 'Indie games, cozy worlds, and speedruns.',
      favoriteGenres: ['indie'],
      favoritePlatforms: ['Switch'],
    },
  });
  await db.genre.createMany({
    data: [
      { id: 999001, name: 'Adventure', slug: 'adventure' },
      { id: 999002, name: 'RPG', slug: 'rpg' },
      { id: 999003, name: 'Indie', slug: 'indie' },
    ],
    skipDuplicates: true,
  });
  const game = await db.game.create({
    data: {
      rawgId,
      name: 'Test Cartridge',
      slug: 'test-cartridge',
      releasedAt: new Date('2020-01-01'),
      genres: {
        create: [{ genreId: 999001 }, { genreId: 999002 }],
      },
    },
  });
  const entry = await db.libraryEntry.create({
    data: {
      userId: demo.id,
      gameId: game.id,
      status: 'PLAYING',
      ratingHalf: 9,
      favorite: true,
      platform: 'PC',
      visibility: 'PUBLIC',
      startedAt: new Date('2026-11-01'),
      notes: 'The opening hours are wonderful.',
      sessions: {
        create: [
          {
            playedAt: new Date(Date.now() - 86400000),
            durationMin: 90,
            platform: 'PC',
            progress: 40,
            milestone: 'Reached the first city',
            notes: 'Took the scenic route.',
          },
          {
            playedAt: new Date(Date.now() - 2 * 86400000),
            durationMin: 45,
            platform: 'PC',
            progress: 20,
          },
          {
            playedAt: new Date(Date.now() - 4 * 86400000),
            durationMin: 120,
            platform: 'PC',
            progress: 10,
          },
        ],
      },
    },
  });
  await db.activityEvent.createMany({
    data: [
      { userId: demo.id, entryId: entry.id, kind: 'GAME_STARTED', visibility: 'PUBLIC', data: {} },
      {
        userId: demo.id,
        entryId: entry.id,
        kind: 'FAVORITE_ADDED',
        visibility: 'PUBLIC',
        data: {},
      },
    ],
  });
  await db.review.create({
    data: {
      userId: demo.id,
      gameId: game.id,
      ratingHalf: 9,
      body: 'A small, careful game with a big heart. The pacing is excellent and every session feels meaningful.',
      spoiler: false,
    },
  });
  const collection = await db.collection.create({
    data: {
      userId: demo.id,
      name: 'Rainy Day Favourites',
      description: 'Games for slow evenings and a warm drink.',
      visibility: 'PUBLIC',
      games: { create: [{ gameId: game.id }] },
    },
  });
  const peerEntry = await db.libraryEntry.create({
    data: {
      userId: peer.id,
      gameId: game.id,
      status: 'COMPLETED',
      ratingHalf: 10,
      favorite: true,
      visibility: 'PUBLIC',
    },
  });
  await db.activityEvent.create({
    data: {
      userId: peer.id,
      entryId: peerEntry.id,
      kind: 'GAME_COMPLETED',
      visibility: 'PUBLIC',
      data: {},
    },
  });
  await db.follow.createMany({
    data: [
      { followerId: demo.id, followedId: peer.id, status: 'ACCEPTED' },
      { followerId: peer.id, followedId: demo.id, status: 'ACCEPTED' },
    ],
    skipDuplicates: true,
  });
  await db.notification.create({
    data: {
      userId: demo.id,
      actorId: peer.id,
      kind: 'FOLLOW',
      data: {},
      dedupeKey: 'visual-seed-follow',
    },
  });
  await db.notification.create({
    data: {
      userId: demo.id,
      actorId: peer.id,
      kind: 'COMMENT',
      data: {},
      dedupeKey: 'visual-seed-comment',
    },
  });
  console.log(
    JSON.stringify({
      seeded: true,
      demo: { email: demoEmail, username: demo.username, password },
      collectionId: collection.id,
      gameId: rawgId,
    }),
  );
  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
