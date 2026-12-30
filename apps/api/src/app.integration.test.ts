import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { io as connectSocket, type Socket } from 'socket.io-client';
import { createApp } from './app';
import type { GameData, GameProvider } from './games/provider';
import type { Mailer } from './mailer';
import { attachRealtime } from './realtime/socket';
import { cleanupExpired } from './maintenance/cleanup';

const testUrl = process.env.TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
    throw new Error('Integration tests require a local database whose name ends in _test.');
  }
}
const suite = testUrl ? describe : describe.skip;

if (testUrl)
  suite('authentication and personal library against PostgreSQL', () => {
    const db = new PrismaClient({ datasources: { db: { url: testUrl } } });
    const sent: { kind: string; email: string; token: string }[] = [];
    const mailer: Mailer = {
      async sendVerification(email, token) {
        sent.push({ kind: 'verify', email, token });
      },
      async sendPasswordReset(email, token) {
        sent.push({ kind: 'reset', email, token });
      },
    };
    const game: GameData = {
      externalId: 987654321,
      name: 'Synthetic integration fixture',
      slug: 'fixture',
      coverUrl: null,
      released: null,
      externalRating: null,
      description: null,
      website: null,
      genres: [{ id: 999002, name: 'Synthetic', slug: 'synthetic' }],
      platforms: ['PC'],
      developers: ['Synthetic Studio'],
      publishers: [],
      tags: [{ id: 1, name: 'Tag', slug: 'tag' }],
      screenshots: [],
      stores: [],
    };
    const provider: GameProvider = {
      async detail() {
        return game;
      },
      async list() {
        return { count: 1, hasNext: false, results: [game] };
      },
    };
    const app = createApp(db, mailer, provider);
    const server = createServer(app);
    const realtime = attachRealtime(server, db);
    let socketUrl = '';
    const prefix = randomUUID().replaceAll('-', '').slice(0, 12);
    const email = `${prefix}@gamelog.test`;
    const username = `u${prefix}`;
    const password = 'correct-horse-battery-staple';
    const write = { 'X-GameLog-Request': '1' };
    let userId = '';
    let otherUserId = '';
    let otherAccess = '';
    let access = '';
    let cookie = '';
    let entryId = '';
    let reportId = '';

    beforeAll(async () => {
      await db.$connect();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test server address');
      socketUrl = `http://127.0.0.1:${address.port}`;
    });
    afterAll(async () => {
      if (reportId) await db.report.deleteMany({ where: { id: reportId } });
      if (userId) await db.auditLog.deleteMany({ where: { actorId: userId } });
      if (userId) await db.user.deleteMany({ where: { id: userId } });
      if (otherUserId) await db.user.deleteMany({ where: { id: otherUserId } });
      await db.user.deleteMany({ where: { email: `delete-${email}` } });
      await db.game.deleteMany({
        where: { rawgId: game.externalId, library: { none: {} }, reviews: { none: {} } },
      });
      await realtime.close();
      await db.$disconnect();
    });

    it('rejects unverified, invalid, and cross-origin requests', async () => {
      await request(server).post('/api/v1/auth/register').send({}).expect(403);
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .set('Origin', 'https://attacker.example')
        .send({})
        .expect(403);
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .send({ email, username, password: 'short' })
        .expect(400);
      await request(server).get('/api/v1/admin/overview').expect(401);
      // A public optional-auth route must reject an invalid bearer instead of hanging.
      await request(server)
        .get('/api/v1/users?search=ab')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    });

    it('registers, verifies a single-use token, and logs in', async () => {
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .send({ email, username, password })
        .expect(201);
      userId = (await db.user.findUniqueOrThrow({ where: { email } })).id;
      await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email, password })
        .expect(403);
      const token = sent.find(
        (message) => message.kind === 'verify' && message.email === email,
      )!.token;
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token })
        .expect(200);
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token })
        .expect(400);
      const login = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email, password })
        .expect(200);
      access = login.body.data.accessToken;
      cookie = login.headers['set-cookie'][0].split(';')[0];
      await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      await request(server)
        .get('/api/v1/admin/overview')
        .set('Authorization', `Bearer ${access}`)
        .expect(403);
    });

    it('rotates refresh tokens and revokes the session on reuse', async () => {
      const rotated = await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', cookie)
        .expect(200);
      const newerAccess = rotated.body.data.accessToken;
      await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', cookie)
        .expect(401);
      await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${newerAccess}`)
        .expect(401);
      const login = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email, password })
        .expect(200);
      access = login.body.data.accessToken;
      cookie = login.headers['set-cookie'][0].split(';')[0];
    });

    it('enforces unique library entries, version checks, and derived playtime', async () => {
      const authorization = { ...write, Authorization: `Bearer ${access}` };
      const coldStart = await request(server)
        .get('/api/v1/recommendations')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(coldStart.body.data).toMatchObject({ personalized: false, evidenceGames: 0 });
      const results = await Promise.all(
        [1, 2].map(() =>
          request(server)
            .post('/api/v1/library')
            .set(authorization)
            .send({ externalId: game.externalId, status: 'WISHLIST' }),
        ),
      );
      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
      entryId = results.find((result) => result.status === 201)!.body.data.id;
      const library = await request(server)
        .get('/api/v1/library?search=synthetic')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(library.body.data).toMatchObject({ total: 1, page: 1, hasNext: false });
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authorization)
        .send({ version: 1, status: 'PLAYING' })
        .expect(200);
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authorization)
        .send({ version: 1, status: 'COMPLETED' })
        .expect(409);
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authorization)
        .send({ version: 2, ratingHalf: 9, favorite: true })
        .expect(200);
      const details = await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authorization)
        .send({
          version: 3,
          platform: 'PC',
          notes: 'Synthetic notes',
          startedAt: '2026-01-02',
          completedAt: '2026-02-03',
          replayCount: 2,
        })
        .expect(200);
      expect(details.body.data).toMatchObject({
        platform: 'PC',
        notes: 'Synthetic notes',
        replayCount: 2,
      });
      expect(
        await db.activityEvent.count({ where: { userId, kind: 'FAVORITE_ADDED' } }),
      ).toBeGreaterThan(0);
      for (const sort of ['updated', 'rating', 'name', 'status']) {
        await request(server)
          .get(`/api/v1/library?sort=${sort}`)
          .set('Authorization', `Bearer ${access}`)
          .expect(200);
      }
      await request(server).get(`/api/v1/games/${game.externalId}/similar`).expect(200);
      const recommendations = await request(server)
        .get('/api/v1/recommendations')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(recommendations.body.data.items).toHaveLength(0);
      await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(authorization)
        .send({ playedAt: new Date().toISOString(), durationMin: -5 })
        .expect(400);
      const session = await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(authorization)
        .send({ playedAt: new Date(Date.now() - 1000).toISOString(), durationMin: 75 })
        .expect(201);
      expect(
        (
          await request(server)
            .get('/api/v1/analytics/summary')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.totalMinutes,
      ).toBe(75);
      await request(server)
        .patch(`/api/v1/library/sessions/${session.body.data.id}`)
        .set(authorization)
        .send({ durationMin: 90 })
        .expect(200);
      expect(
        (
          await request(server)
            .get('/api/v1/analytics/summary')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.totalMinutes,
      ).toBe(90);
      const today = new Date().toISOString().slice(0, 10);
      const activity = await request(server)
        .get(`/api/v1/analytics/activity?from=${today}&to=${today}&timeZone=UTC`)
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(activity.body.data).toMatchObject({ totalMinutes: 90, sessions: 1, longestStreak: 1 });
      const summary = await request(server)
        .get('/api/v1/analytics/summary')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(summary.body.data).toMatchObject({
        dropped: 0,
        backlog: 0,
        reviewActivity: { reviews: 0 },
      });
      expect(summary.body.data.favoriteGenres).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Synthetic' })]),
      );
      expect(summary.body.data.mostPlayedGames[0]).toMatchObject({
        name: 'Synthetic integration fixture',
        minutes: 90,
      });
      const exported = await request(server)
        .get('/api/v1/analytics/export.json')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(exported.body.profile.username).toBe(username);
      expect(exported.body.profile.passwordHash).toBeUndefined();
      await request(server)
        .get('/api/v1/analytics/library.csv')
        .set('Authorization', `Bearer ${access}`)
        .expect(200)
        .expect('Content-Type', /text\/csv/);
      await request(server)
        .delete(`/api/v1/library/sessions/${session.body.data.id}`)
        .set(authorization)
        .expect(204);
      expect(
        (
          await request(server)
            .get('/api/v1/analytics/summary')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.totalMinutes,
      ).toBe(0);
      await request(server)
        .patch('/api/v1/library/bulk')
        .set(authorization)
        .send({ ids: [entryId], status: 'REPLAY' })
        .expect(200)
        .expect(({ body }) => expect(body.data.updated).toBe(1));
    }, 30_000);

    it('uses a single-use reset token and revokes existing sessions', async () => {
      await request(server)
        .post('/api/v1/auth/forgot-password')
        .set(write)
        .send({ email })
        .expect(200);
      const token = sent.find(
        (message) => message.kind === 'reset' && message.email === email,
      )!.token;
      const newPassword = 'another-strong-password-123';
      await request(server)
        .post('/api/v1/auth/reset-password')
        .set(write)
        .send({ token, password: newPassword })
        .expect(200);
      await request(server)
        .post('/api/v1/auth/reset-password')
        .set(write)
        .send({ token, password: newPassword })
        .expect(400);
      await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${access}`)
        .expect(401);
      await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', cookie)
        .expect(401);
      const login = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email, password: newPassword })
        .expect(200);
      access = login.body.data.accessToken;
    });

    it('does not let another user mutate private library entries', async () => {
      const otherEmail = `other-${email}`;
      const otherUsername = `v${prefix}`;
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .send({ email: otherEmail, username: otherUsername, password })
        .expect(201);
      otherUserId = (await db.user.findUniqueOrThrow({ where: { email: otherEmail } })).id;
      const token = sent.find(
        (message) => message.kind === 'verify' && message.email === otherEmail,
      )!.token;
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token })
        .expect(200);
      const login = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email: otherEmail, password })
        .expect(200);
      otherAccess = login.body.data.accessToken;
      const authorization = { ...write, Authorization: `Bearer ${login.body.data.accessToken}` };
      await request(server).delete(`/api/v1/library/${entryId}`).set(authorization).expect(404);
      await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(authorization)
        .send({ playedAt: new Date(Date.now() - 1000).toISOString(), durationMin: 10 })
        .expect(404);
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authorization)
        .send({ version: 2, status: 'COMPLETED' })
        .expect(409);
    });

    it('updates one review per user and deduplicates simultaneous helpful votes', async () => {
      const owner = { ...write, Authorization: `Bearer ${access}` };
      const other = { ...write, Authorization: `Bearer ${otherAccess}` };
      const first = await request(server)
        .put('/api/v1/reviews')
        .set(owner)
        .send({
          externalId: game.externalId,
          ratingHalf: 9,
          body: 'A synthetic review.',
          spoiler: true,
        })
        .expect(200);
      const id = first.body.data.id;
      const updated = await request(server)
        .put('/api/v1/reviews')
        .set(owner)
        .send({
          externalId: game.externalId,
          ratingHalf: 8,
          body: 'Updated synthetic review.',
          spoiler: false,
        })
        .expect(200);
      expect(updated.body.data.id).toBe(id);
      const socket = connectSocket(socketUrl, {
        path: '/api/v1/socket.io',
        transports: ['websocket'],
        auth: { token: access },
        reconnection: false,
      });
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
      });
      const signal = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('No realtime notification')), 10_000);
        socket.once('notifications:changed', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      const likes = await Promise.all(
        [1, 2].map(() => request(server).put(`/api/v1/reviews/${id}/like`).set(other)),
      );
      expect(likes.map((response) => response.status)).toEqual([200, 200]);
      await signal;
      socket.disconnect();
      const listing = await request(server)
        .get(`/api/v1/reviews?externalId=${game.externalId}`)
        .set('Authorization', `Bearer ${otherAccess}`)
        .expect(200);
      expect(listing.body.data).toMatchObject({ count: 1, average: 4 });
      expect(listing.body.data.items[0]).toMatchObject({
        id,
        likedByMe: true,
        _count: { likes: 1 },
      });
      // Review filters: minimum rating, spoiler exclusion, and friends-only visibility.
      expect(
        (
          await request(server)
            .get(`/api/v1/reviews?externalId=${game.externalId}&minRating=10`)
            .expect(200)
        ).body.data.count,
      ).toBe(0);
      expect(
        (
          await request(server)
            .get(`/api/v1/reviews?externalId=${game.externalId}&spoilers=exclude`)
            .expect(200)
        ).body.data.count,
      ).toBe(1);
      expect(
        (
          await request(server)
            .get(`/api/v1/reviews?externalId=${game.externalId}&friends=true`)
            .set('Authorization', `Bearer ${otherAccess}`)
            .expect(200)
        ).body.data.count,
      ).toBe(0);
      await request(server)
        .get(`/api/v1/reviews?externalId=${game.externalId}&friends=true`)
        .expect(401);
      expect(await db.notification.count({ where: { userId, kind: 'REVIEW_LIKE' } })).toBe(1);
      const comment = await request(server)
        .post(`/api/v1/reviews/${id}/comments`)
        .set(other)
        .send({ body: 'Synthetic comment' })
        .expect(201);
      await request(server)
        .patch(`/api/v1/comments/${comment.body.data.id}`)
        .set(owner)
        .send({ body: 'Not yours' })
        .expect(404);
      await request(server)
        .patch(`/api/v1/comments/${comment.body.data.id}`)
        .set(other)
        .send({ body: 'Edited comment' })
        .expect(200);
      const reply = await request(server)
        .post(`/api/v1/reviews/${id}/comments`)
        .set(owner)
        .send({ body: 'Synthetic reply', parentId: comment.body.data.id })
        .expect(201);
      expect(reply.body.data.parentId).toBe(comment.body.data.id);
      expect(
        (await request(server).get(`/api/v1/reviews/${id}/comments`).expect(200)).body.data,
      ).toHaveLength(2);
      expect(await db.notification.count({ where: { userId, kind: 'COMMENT' } })).toBe(1);
      expect(await db.notification.count({ where: { userId: otherUserId, kind: 'REPLY' } })).toBe(
        1,
      );
      // @mentions notify visible recipients but not the author themselves.
      await request(server)
        .post(`/api/v1/reviews/${id}/comments`)
        .set(owner)
        .send({ body: `Hello @v${prefix} and @${username}` })
        .expect(201);
      expect(await db.notification.count({ where: { userId: otherUserId, kind: 'MENTION' } })).toBe(
        1,
      );
      expect(await db.notification.count({ where: { userId, kind: 'MENTION' } })).toBe(0);
      await request(server)
        .delete(`/api/v1/comments/${comment.body.data.id}`)
        .set(other)
        .expect(204);
      expect(
        (await request(server).get(`/api/v1/reviews/${id}/comments`).expect(200)).body.data,
      ).toHaveLength(1);
      await request(server).delete(`/api/v1/reviews/${id}`).set(other).expect(403);
      await request(server).delete(`/api/v1/reviews/${id}/like`).set(other).expect(204);
      await request(server).delete(`/api/v1/reviews/${id}`).set(owner).expect(204);
    }, 30_000);

    it('enforces private follow requests, blocking, and notification visibility', async () => {
      const owner = { ...write, Authorization: `Bearer ${access}` };
      const other = { ...write, Authorization: `Bearer ${otherAccess}` };
      await request(server)
        .patch('/api/v1/users/me')
        .set(other)
        .send({ isPrivate: true, bio: 'Private synthetic bio' })
        .expect(200);
      const hidden = await request(server)
        .get(`/api/v1/users/v${prefix}`)
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(hidden.body.data.canView).toBe(false);
      expect(hidden.body.data.bio).toBeUndefined();
      await request(server)
        .put(`/api/v1/users/${otherUserId}/follow`)
        .set(owner)
        .expect(200)
        .expect(({ body }) => expect(body.data.status).toBe('PENDING'));
      await request(server).put(`/api/v1/users/${otherUserId}/follow`).set(owner).expect(200);
      expect(
        await db.notification.count({ where: { userId: otherUserId, kind: 'FOLLOW_REQUEST' } }),
      ).toBe(1);
      const requests = await request(server)
        .get('/api/v1/social/requests')
        .set('Authorization', `Bearer ${otherAccess}`)
        .expect(200);
      expect(requests.body.data[0].user.id).toBe(userId);
      await request(server).post(`/api/v1/social/requests/${userId}/accept`).set(other).expect(204);
      const visible = await request(server)
        .get(`/api/v1/users/v${prefix}`)
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(visible.body.data).toMatchObject({
        canView: true,
        bio: 'Private synthetic bio',
        followStatus: 'ACCEPTED',
      });
      await request(server)
        .put('/api/v1/reviews')
        .set(other)
        .send({ externalId: game.externalId, ratingHalf: 8, body: 'A follower-visible review.' })
        .expect(200);
      const otherEntry = await request(server)
        .post('/api/v1/library')
        .set(other)
        .send({ externalId: game.externalId, status: 'PLAYING' })
        .expect(201);
      const feedBeforeSharing = await request(server)
        .get('/api/v1/feed')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        feedBeforeSharing.body.data.items.some(
          (item: { kind: string; user: { id: string } }) =>
            item.user.id === otherUserId && item.kind === 'REVIEW_PUBLISHED',
        ),
      ).toBe(true);
      expect(
        feedBeforeSharing.body.data.items.some(
          (item: { kind: string; user: { id: string } }) =>
            item.user.id === otherUserId && item.kind === 'GAME_STARTED',
        ),
      ).toBe(false);
      await request(server)
        .patch(`/api/v1/library/${otherEntry.body.data.id}`)
        .set(other)
        .send({ version: 1, visibility: 'FOLLOWERS' })
        .expect(200);
      const feedAfterSharing = await request(server)
        .get('/api/v1/feed')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        feedAfterSharing.body.data.items.some(
          (item: { kind: string; user: { id: string } }) =>
            item.user.id === otherUserId && item.kind === 'GAME_STARTED',
        ),
      ).toBe(true);
      await request(server)
        .patch(`/api/v1/library/${otherEntry.body.data.id}`)
        .set(other)
        .send({ version: 2, visibility: 'PRIVATE' })
        .expect(200);
      expect(
        (
          await request(server)
            .get('/api/v1/feed')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.items.some(
          (item: { kind: string; user: { id: string } }) =>
            item.user.id === otherUserId && item.kind === 'GAME_STARTED',
        ),
      ).toBe(false);
      const inbox = await request(server)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        inbox.body.data.items.some((item: { kind: string }) => item.kind === 'FOLLOW_ACCEPTED'),
      ).toBe(true);
      await request(server).put(`/api/v1/users/${otherUserId}/block`).set(owner).expect(204);
      await request(server)
        .get(`/api/v1/users/v${prefix}`)
        .set('Authorization', `Bearer ${access}`)
        .expect(404);
      expect(
        (
          await request(server)
            .get('/api/v1/feed')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.items.some((item: { user: { id: string } }) => item.user.id === otherUserId),
      ).toBe(false);
      await request(server).put(`/api/v1/users/${userId}/follow`).set(other).expect(404);
      const filteredInbox = await request(server)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        filteredInbox.body.data.items.some(
          (item: { actorId: string }) => item.actorId === otherUserId,
        ),
      ).toBe(false);
      expect(
        await db.follow.count({ where: { followerId: userId, followedId: otherUserId } }),
      ).toBe(0);
      await request(server).delete(`/api/v1/users/${otherUserId}/block`).set(owner).expect(204);
      await request(server).post('/api/v1/notifications/read-all').set(owner).expect(204);
      expect(
        (
          await request(server)
            .get('/api/v1/notifications')
            .set('Authorization', `Bearer ${access}`)
            .expect(200)
        ).body.data.unreadCount,
      ).toBe(0);
    }, 30_000);

    it('rejects unauthenticated sockets and disconnects revoked sessions', async () => {
      const invalid = connectSocket(socketUrl, {
        path: '/api/v1/socket.io',
        transports: ['websocket'],
        auth: { token: 'invalid' },
        reconnection: false,
      });
      const error = await new Promise<Error>((resolve) => invalid.once('connect_error', resolve));
      expect(error.message).toBe('unauthorized');
      invalid.disconnect();
      const socket: Socket = connectSocket(socketUrl, {
        path: '/api/v1/socket.io',
        transports: ['websocket'],
        auth: { token: otherAccess },
        reconnection: false,
      });
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
      });
      const disconnected = new Promise<void>((resolve) =>
        socket.once('disconnect', () => resolve()),
      );
      await request(server)
        .post('/api/v1/auth/logout-all')
        .set({ ...write, Authorization: `Bearer ${otherAccess}` })
        .expect(204);
      await disconnected;
    }, 20_000);

    it('restricts moderation to roles and records administrative changes', async () => {
      const owner = { ...write, Authorization: `Bearer ${access}` };
      const report = await request(server)
        .post('/api/v1/reports')
        .set(owner)
        .send({ targetType: 'USER', targetId: otherUserId, reason: 'Synthetic moderation report' })
        .expect(201);
      reportId = report.body.data.id;
      await request(server)
        .post('/api/v1/reports')
        .set(owner)
        .send({ targetType: 'USER', targetId: otherUserId, reason: 'Synthetic duplicate report' })
        .expect(409);
      await request(server)
        .get('/api/v1/admin/reports')
        .set('Authorization', `Bearer ${access}`)
        .expect(403);
      await request(server)
        .post(`/api/v1/admin/users/${otherUserId}/suspend`)
        .set(owner)
        .send({ reason: 'Synthetic suspension reason' })
        .expect(403);
      await db.user.update({ where: { id: userId }, data: { role: 'ADMIN' } });
      const reports = await request(server)
        .get('/api/v1/admin/reports')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(reports.body.data.some((item: { id: string }) => item.id === reportId)).toBe(true);
      await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(owner)
        .send({ status: 'RESOLVED' })
        .expect(204);
      await request(server)
        .post(`/api/v1/admin/users/${otherUserId}/suspend`)
        .set(owner)
        .send({ reason: 'Synthetic suspension reason' })
        .expect(204);
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: otherUserId } })).suspendedAt,
      ).not.toBeNull();
      await request(server)
        .post(`/api/v1/admin/users/${userId}/suspend`)
        .set(owner)
        .send({ reason: 'Synthetic suspension reason' })
        .expect(403);
      await request(server)
        .post(`/api/v1/admin/users/${otherUserId}/restore`)
        .set(owner)
        .expect(204);
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: otherUserId } })).suspendedAt,
      ).toBeNull();
      const audit = await request(server)
        .get('/api/v1/admin/audit')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        audit.body.data
          .filter((item: { actorId: string }) => item.actorId === userId)
          .map((item: { action: string }) => item.action),
      ).toEqual(expect.arrayContaining(['REPORT_RESOLVED', 'USER_SUSPENDED', 'USER_RESTORED']));
    }, 30_000);

    it('supports collections with visibility controls, review sorting, and session management', async () => {
      const owner = { ...write, Authorization: `Bearer ${access}` };
      const created = await request(server)
        .post('/api/v1/collections')
        .set(owner)
        .send({ name: 'Favorites', description: 'Top picks', visibility: 'PRIVATE' })
        .expect(201);
      const colId: string = created.body.data.id;
      expect(
        await db.activityEvent.count({ where: { userId, kind: 'COLLECTION_CREATED' } }),
      ).toBeGreaterThan(0);
      await request(server)
        .put(`/api/v1/collections/${colId}/games`)
        .set(owner)
        .send({ externalId: game.externalId })
        .expect(200);
      // Idempotent duplicate add
      await request(server)
        .put(`/api/v1/collections/${colId}/games`)
        .set(owner)
        .send({ externalId: game.externalId })
        .expect(200);
      // Private collection hidden from anonymous viewer
      await request(server).get(`/api/v1/collections/${colId}`).expect(404);
      // Publish collection and verify public access + user collection listing
      await request(server)
        .patch(`/api/v1/collections/${colId}`)
        .set(owner)
        .send({ visibility: 'PUBLIC' })
        .expect(200);
      const publicCol = await request(server).get(`/api/v1/collections/${colId}`).expect(200);
      expect(publicCol.body.data.games).toHaveLength(1);
      const listed = await request(server).get(`/api/v1/users/${username}/collections`).expect(200);
      expect(listed.body.data.some((c: { id: string }) => c.id === colId)).toBe(true);
      await request(server)
        .delete(`/api/v1/collections/${colId}/games/${game.externalId}`)
        .set(owner)
        .expect(204);
      await request(server).delete(`/api/v1/collections/${colId}`).set(owner).expect(204);

      // Review sorting parameter accepted
      for (const sort of ['recent', 'liked', 'highest', 'lowest']) {
        const sorted = await request(server)
          .get(`/api/v1/reviews?externalId=${game.externalId}&sort=${sort}`)
          .expect(200);
        expect(sorted.body.data.sort).toBe(sort);
      }

      // Followers & following lists accessible for public profile
      await request(server).get(`/api/v1/users/${username}/followers`).expect(200);
      await request(server).get(`/api/v1/users/${username}/following`).expect(200);

      // Session list shows current session
      const sessions = await request(server)
        .get('/api/v1/auth/sessions')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(sessions.body.data.some((s: { isCurrent: boolean }) => s.isCurrent)).toBe(true);

      // Change password rejects wrong current password, keeps current session alive,
      // and revokes a second active session (reset-password test set password earlier).
      const secondLogin = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email, password: 'another-strong-password-123' })
        .expect(200);
      const secondAccess: string = secondLogin.body.data.accessToken;
      await request(server)
        .post('/api/v1/auth/change-password')
        .set(owner)
        .send({ currentPassword: 'wrong-password-here', newPassword: 'new-strong-password-123' })
        .expect(401);
      await request(server)
        .post('/api/v1/auth/change-password')
        .set(owner)
        .send({ currentPassword: 'another-strong-password-123', newPassword: password })
        .expect(200);
      await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${secondAccess}`)
        .expect(401);
      await request(server)
        .delete('/api/v1/auth/me')
        .set(owner)
        .send({ password: 'wrong-password-here' })
        .expect(401);
    }, 30_000);

    it('hides suspended-actor notifications and handles concurrent writes safely', async () => {
      const owner = { ...write, Authorization: `Bearer ${access}` };
      // Create a notification from otherUserId, then suspend otherUserId and confirm hidden.
      const notif = await db.notification.create({
        data: {
          userId,
          actorId: otherUserId,
          kind: 'FOLLOW',
          data: {},
          dedupeKey: `susp-test:${prefix}`,
        },
      });
      await request(server)
        .post(`/api/v1/admin/users/${otherUserId}/suspend`)
        .set(owner)
        .send({ reason: 'Verify suspended actor hiding' })
        .expect(204);
      const inboxSuspended = await request(server)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        inboxSuspended.body.data.items.some((item: { id: string }) => item.id === notif.id),
      ).toBe(false);
      expect(inboxSuspended.body.data.unreadCount).toBe(0);
      await request(server).patch(`/api/v1/notifications/${notif.id}/read`).set(owner).expect(404);
      await request(server)
        .post(`/api/v1/admin/users/${otherUserId}/restore`)
        .set(owner)
        .expect(204);
      await db.notification.delete({ where: { id: notif.id } });

      // Concurrency: simultaneous profile updates both succeed without corruption.
      const [profileA, profileB] = await Promise.all([
        request(server).patch('/api/v1/users/me').set(owner).send({ bio: 'Concurrent bio A' }),
        request(server).patch('/api/v1/users/me').set(owner).send({ bio: 'Concurrent bio B' }),
      ]);
      expect([profileA.status, profileB.status]).toEqual([200, 200]);
      const finalBio = (await db.user.findUniqueOrThrow({ where: { id: userId } })).bio;
      expect(['Concurrent bio A', 'Concurrent bio B']).toContain(finalBio);
      await request(server).patch('/api/v1/users/me').set(owner).send({ bio: null }).expect(200);

      // Concurrency: duplicate background cleanup runs are safe and remove expired rows.
      const expiredSession = await db.session.create({
        data: {
          userId,
          expiresAt: new Date(Date.now() - 1000),
          refreshTokens: {
            create: { digest: `expired-${prefix}`, expiresAt: new Date(Date.now() - 1000) },
          },
        },
      });
      await db.actionToken.create({
        data: {
          userId,
          digest: `expired-action-${prefix}`,
          purpose: 'VERIFY_EMAIL',
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      const [cleanA, cleanB] = await Promise.all([cleanupExpired(db), cleanupExpired(db)]);
      expect(cleanA.deletedSessions + cleanB.deletedSessions).toBeGreaterThanOrEqual(1);
      expect(await db.session.findUnique({ where: { id: expiredSession.id } })).toBeNull();

      // Concurrency: simultaneous duplicate library adds (delete first so race is fresh)
      const freshEntries = await db.libraryEntry.findMany({
        where: { userId, game: { rawgId: game.externalId } },
      });
      for (const row of freshEntries) await db.libraryEntry.delete({ where: { id: row.id } });
      const [addA, addB] = await Promise.all([
        request(server)
          .post('/api/v1/library')
          .set(owner)
          .send({ externalId: game.externalId, status: 'WISHLIST' }),
        request(server)
          .post('/api/v1/library')
          .set(owner)
          .send({ externalId: game.externalId, status: 'PLAYING' }),
      ]);
      expect([addA.status, addB.status].sort()).toEqual([201, 409]);
      const winnerId: string = addA.status === 201 ? addA.body.data.id : addB.body.data.id;

      // Concurrency: simultaneous optimistic-version library updates
      const [updA, updB] = await Promise.all([
        request(server)
          .patch(`/api/v1/library/${winnerId}`)
          .set(owner)
          .send({ version: 1, status: 'COMPLETED' }),
        request(server)
          .patch(`/api/v1/library/${winnerId}`)
          .set(owner)
          .send({ version: 1, status: 'ON_HOLD' }),
      ]);
      expect([updA.status, updB.status].sort()).toEqual([200, 409]);

      // Concurrency: simultaneous review upserts leave exactly one review per (user, game)
      const [revA, revB] = await Promise.all([
        request(server).put('/api/v1/reviews').set(owner).send({
          externalId: game.externalId,
          ratingHalf: 8,
          body: 'Concurrent review A',
          spoiler: false,
        }),
        request(server).put('/api/v1/reviews').set(owner).send({
          externalId: game.externalId,
          ratingHalf: 9,
          body: 'Concurrent review B',
          spoiler: false,
        }),
      ]);
      expect([revA.status, revB.status]).toEqual([200, 200]);
      expect(await db.review.count({ where: { userId, game: { rawgId: game.externalId } } })).toBe(
        1,
      );

      // Moderation content removal records AuditLog entries
      const savedReview = await db.review.findFirstOrThrow({
        where: { userId, game: { rawgId: game.externalId } },
      });
      const comment = await request(server)
        .post(`/api/v1/reviews/${savedReview.id}/comments`)
        .set(owner)
        .send({ body: 'Moderation target comment' })
        .expect(201);
      await request(server)
        .delete(`/api/v1/admin/comments/${comment.body.data.id}`)
        .set(owner)
        .expect(204);
      await request(server)
        .delete(`/api/v1/admin/reviews/${savedReview.id}`)
        .set(owner)
        .expect(204);
      const audit = await request(server)
        .get('/api/v1/admin/audit')
        .set('Authorization', `Bearer ${access}`)
        .expect(200);
      expect(
        audit.body.data
          .filter((item: { actorId: string }) => item.actorId === userId)
          .map((item: { action: string }) => item.action),
      ).toEqual(expect.arrayContaining(['COMMENT_REMOVED', 'REVIEW_REMOVED']));
    }, 30_000);

    it('deletes an account with password confirmation and cascades owned data', async () => {
      const tempEmail = `delete-${email}`;
      const tempUsername = `d${prefix}`;
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .send({ email: tempEmail, username: tempUsername, password })
        .expect(201);
      const temp = await db.user.findUniqueOrThrow({ where: { email: tempEmail } });
      const token = sent.find(
        (message) => message.kind === 'verify' && message.email === tempEmail,
      )!.token;
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token })
        .expect(200);
      const login = await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email: tempEmail, password })
        .expect(200);
      const auth = { ...write, Authorization: `Bearer ${login.body.data.accessToken}` };
      await request(server).get('/api/v1/library').set(auth).expect(200);
      await request(server)
        .delete('/api/v1/auth/me')
        .set(auth)
        .send({ password: 'wrong-password' })
        .expect(401);
      await request(server).delete('/api/v1/auth/me').set(auth).send({ password }).expect(204);
      expect(await db.user.findUnique({ where: { id: temp.id } })).toBeNull();
      expect(await db.session.count({ where: { userId: temp.id } })).toBe(0);
      await request(server).get('/api/v1/auth/me').set(auth).expect(401);
    }, 30_000);
  });
