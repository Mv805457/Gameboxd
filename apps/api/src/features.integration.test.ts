import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createApp } from './app';
import type { GameData, GameProvider } from './games/provider';
import type { Mailer } from './mailer';
import type { OAuthClient, OAuthProfile } from './auth/oauth';
import { AppError } from './errors';
import { createJobProcessor, runReleaseAlerts } from './jobs/processors';
import { runTrackedJob } from './jobs/runner';
import { registerSchedules, redisConnectionOptions, SCHEDULED_JOBS } from './jobs/queues';

const testUrl = process.env.TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
    throw new Error('Integration tests require a local database whose name ends in _test.');
  }
}
const suite = testUrl ? describe : describe.skip;

const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89,
]);

if (testUrl)
  suite('core feature integrations against PostgreSQL', () => {
    const db = new PrismaClient({ datasources: { db: { url: testUrl } } });
    const sent: { kind: string; email: string; token: string }[] = [];
    const mailer: Mailer = {
      async sendVerification(email, token) {
        sent.push({ kind: 'verify', email, token });
      },
      async sendPasswordReset(email, token) {
        sent.push({ kind: 'reset', email, token });
      },
      async sendEmail() {},
    };
    const games: GameData[] = [
      {
        externalId: 810001,
        name: 'Autocomplete Alpha',
        slug: 'autocomplete-alpha',
        coverUrl: null,
        released: '2024-05-01',
        externalRating: 4.5,
        description: null,
        website: null,
        genres: [{ id: 8101, name: 'Action', slug: 'action' }],
        platforms: ['PC'],
        developers: ['Alpha Studio'],
        publishers: ['Alpha Publishing'],
        tags: [{ id: 1, name: 'Singleplayer', slug: 'singleplayer' }],
        screenshots: [],
        stores: [],
      },
      {
        externalId: 810002,
        name: 'Autocomplete Beta',
        slug: 'autocomplete-beta',
        coverUrl: null,
        released: '2023-02-01',
        externalRating: 3.1,
        description: null,
        website: null,
        genres: [{ id: 8102, name: 'Indie', slug: 'indie' }],
        platforms: ['Switch'],
        developers: ['Beta Studio'],
        publishers: [],
        tags: [],
        screenshots: [],
        stores: [],
      },
    ];
    const listCalls: Record<string, string>[] = [];
    const provider: GameProvider = {
      async detail(id) {
        const found = games.find((game) => game.externalId === id);
        if (!found) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
        return found;
      },
      async list(params) {
        listCalls.push(params);
        const search = params.search?.toLowerCase();
        const results = games.filter(
          (game) =>
            !search ||
            game.name.toLowerCase().includes(search) ||
            game.genres.some((genre) => genre.slug.includes(search)),
        );
        return { count: results.length, results, hasNext: false };
      },
    };
    const oauthProfiles: Record<string, OAuthProfile> = {
      'google:new': {
        provider: 'google',
        providerAccountId: 'google-new-1',
        email: 'oauth-new@example.test',
        emailVerified: true,
        username: null,
        displayName: 'OAuth New',
        avatarUrl: null,
      },
      'github:new': {
        provider: 'github',
        providerAccountId: 'github-new-1',
        email: 'oauth-github@example.test',
        emailVerified: true,
        username: 'oauthgh',
        displayName: 'OAuth GitHub',
        avatarUrl: null,
      },
    };
    const oauth: OAuthClient = {
      configured: () => true,
      buildAuthorizeUrl: (providerName, state) =>
        `https://mock.oauth.test/${providerName}/authorize?state=${encodeURIComponent(state)}`,
      async exchange(providerName, code) {
        if (code === 'fail')
          throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Mock exchange failed.');
        const profile = oauthProfiles[`${providerName}:${code}`];
        if (!profile) {
          if (code === 'existing') {
            return {
              provider: providerName,
              providerAccountId: 'existing-account',
              email: existingEmail,
              emailVerified: true,
              username: null,
              displayName: 'Existing Email',
              avatarUrl: null,
            };
          }
          throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Unknown mock code.');
        }
        return profile;
      },
    };
    const app = createApp(db, mailer, provider, undefined, { oauth });
    const server = createServer(app);
    const write = { 'X-GameLog-Request': '1' };
    const prefix = randomUUID().replaceAll('-', '').slice(0, 10);
    const email = `${prefix}@gamelog.test`;
    const username = `f${prefix}`;
    const password = 'correct-horse-battery-staple';
    const existingEmail = email;
    let userId = '';
    let otherId = '';
    let access = '';
    let otherAccess = '';
    let entryId = '';
    const uploadedFiles: string[] = [];

    const authHeader = (token: string) => ({ ...write, Authorization: `Bearer ${token}` });

    function cookieValue(response: request.Response, name: string) {
      const setCookie = response.headers['set-cookie'] as unknown as string[] | undefined;
      const match = setCookie?.find((value) => value.startsWith(`${name}=`));
      return match ? match.split(';')[0] : '';
    }
    function stateFromLocation(location: string) {
      return new URL(location, 'http://localhost').searchParams.get('state') ?? '';
    }
    function oauthCookieFromStart(response: request.Response) {
      const raw = cookieValue(response, 'gamelog_oauth_state');
      expect(raw).toContain('gamelog_oauth_state=');
      return raw;
    }

    async function registerVerified(emailValue: string, usernameValue: string) {
      await request(server)
        .post('/api/v1/auth/register')
        .set(write)
        .send({ email: emailValue, username: usernameValue, password })
        .expect(201);
      const token = sent.find(
        (message) => message.kind === 'verify' && message.email === emailValue,
      )!.token;
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token })
        .expect(200);
      return request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email: emailValue, password });
    }

    beforeAll(async () => {
      await db.$connect();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const registered = await registerVerified(email, username);
      access = registered.body.data.accessToken;
      userId = registered.body.data.user.id;
      const other = await registerVerified(`other-${email}`, `g${prefix}`);
      otherAccess = other.body.data.accessToken;
      otherId = other.body.data.user.id;
    });
    afterAll(async () => {
      if (userId) await db.user.deleteMany({ where: { id: userId } });
      if (otherId) await db.user.deleteMany({ where: { id: otherId } });
      await db.user.deleteMany({
        where: {
          email: {
            in: [
              'oauth-new@example.test',
              'oauth-github@example.test',
              `oauth-del-${prefix}@example.test`,
            ],
          },
        },
      });
      await db.game.deleteMany({
        where: { rawgId: { in: [810001, 810002, 810003] } },
      });
      await db.jobRun.deleteMany({ where: { name: { startsWith: `test-${prefix}` } } });
      await db.jobRun.deleteMany({ where: { jobId: { startsWith: `job-${prefix}` } } });
      for (const file of uploadedFiles) await unlink(file).catch(() => {});
      await db.$disconnect();
      server.close();
    });

    it('completes Google and GitHub OAuth login, blocks unsafe auto-linking, and supports linking', async () => {
      const providers = await request(server).get('/api/v1/auth/oauth/providers').expect(200);
      expect(providers.body.data).toEqual({ google: true, github: true });

      // Login with a brand new Google identity creates a passwordless account.
      const start = await request(server).get('/api/v1/auth/oauth/google/start').expect(302);
      expect(start.headers.location).toContain('https://mock.oauth.test/google/authorize');
      const state = stateFromLocation(start.headers.location);
      const stateCookie = oauthCookieFromStart(start);
      const callback = await request(server)
        .get(`/api/v1/auth/oauth/google/callback?code=new&state=${encodeURIComponent(state)}`)
        .set('Cookie', stateCookie)
        .expect(302);
      expect(callback.headers.location).toContain('/login?oauth=success');
      const refreshCookie = cookieValue(callback, 'gamelog_refresh');
      const session = await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', refreshCookie)
        .expect(200);
      expect(session.body.data.user).toMatchObject({
        email: 'oauth-new@example.test',
        hasPassword: false,
      });
      const oauthAccess = session.body.data.accessToken;
      const me = await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${oauthAccess}`)
        .expect(200);
      expect(me.body.data.oauthProviders).toEqual(['google']);

      // Passwordless account can add a password without a current password.
      await request(server)
        .post('/api/v1/auth/change-password')
        .set(authHeader(oauthAccess))
        .send({ newPassword: 'a-new-long-password-123' })
        .expect(200);

      // A provider identity matching an existing verified email must not auto-link.
      const existingStart = await request(server)
        .get('/api/v1/auth/oauth/google/start')
        .expect(302);
      const existingState = stateFromLocation(existingStart.headers.location);
      const existingCallback = await request(server)
        .get(
          `/api/v1/auth/oauth/google/callback?code=existing&state=${encodeURIComponent(existingState)}`,
        )
        .set('Cookie', oauthCookieFromStart(existingStart))
        .expect(302);
      expect(existingCallback.headers.location).toContain('ACCOUNT_EXISTS_LINK_REQUIRED');

      // Signed-in linking attaches GitHub to the existing password account.
      const linkStart = await request(server)
        .post('/api/v1/auth/oauth/github/start')
        .set(authHeader(access))
        .send({ mode: 'link' })
        .expect(200);
      const linkState = stateFromLocation(linkStart.body.data.url);
      const linkCallback = await request(server)
        .get(`/api/v1/auth/oauth/github/callback?code=new&state=${encodeURIComponent(linkState)}`)
        .set('Cookie', oauthCookieFromStart(linkStart))
        .expect(302);
      expect(linkCallback.headers.location).toContain('/settings?linked=github');
      expect(
        await db.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: { provider: 'github', providerAccountId: 'github-new-1' },
          },
        }),
      ).toMatchObject({ userId });

      // Linked GitHub login now signs into the same linked user.
      const loginStart = await request(server).get('/api/v1/auth/oauth/github/start').expect(302);
      const loginState = stateFromLocation(loginStart.headers.location);
      const loginCallback = await request(server)
        .get(`/api/v1/auth/oauth/github/callback?code=new&state=${encodeURIComponent(loginState)}`)
        .set('Cookie', oauthCookieFromStart(loginStart))
        .expect(302);
      expect(loginCallback.headers.location).toContain('/login?oauth=success');
      const linkedRefresh = cookieValue(loginCallback, 'gamelog_refresh');
      const linkedSession = await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', linkedRefresh)
        .expect(200);
      expect(linkedSession.body.data.user.id).toBe(userId);

      // A callback with a mismatched state cookie is rejected.
      const badStart = await request(server).get('/api/v1/auth/oauth/google/start').expect(302);
      const badState = stateFromLocation(badStart.headers.location);
      const badCallback = await request(server)
        .get(`/api/v1/auth/oauth/google/callback?code=new&state=${encodeURIComponent(badState)}`)
        .set('Cookie', 'gamelog_oauth_state=wrong')
        .expect(302);
      expect(badCallback.headers.location).toContain('INVALID_OAUTH_STATE');
    }, 30_000);

    it('requires OAuth reauthentication before deleting a passwordless account', async () => {
      // Create a fresh passwordless GitHub user directly for the deletion test.
      const created = await db.user.create({
        data: {
          email: `oauth-del-${prefix}@example.test`,
          username: `del${prefix}`,
          passwordHash: null,
          emailVerifiedAt: new Date(),
          oauthAccounts: {
            create: {
              provider: 'github',
              providerAccountId: `github-delete-${prefix}`,
              email: `oauth-del-${prefix}@example.test`,
            },
          },
        },
      });
      const loginStart = await request(server).get('/api/v1/auth/oauth/github/start').expect(302);
      const loginState = stateFromLocation(loginStart.headers.location);
      // Override the profile id via a dedicated mock code map lookup on provider account id.
      const profile: OAuthProfile = {
        provider: 'github',
        providerAccountId: `github-delete-${prefix}`,
        email: `oauth-del-${prefix}@example.test`,
        emailVerified: true,
        username: `del${prefix}`,
        displayName: null,
        avatarUrl: null,
      };
      const originalExchange = oauth.exchange;
      oauth.exchange = async () => profile;
      const loginCallback = await request(server)
        .get(`/api/v1/auth/oauth/github/callback?code=new&state=${encodeURIComponent(loginState)}`)
        .set('Cookie', oauthCookieFromStart(loginStart))
        .expect(302);
      const refreshToken = cookieValue(loginCallback, 'gamelog_refresh');
      const session = await request(server)
        .post('/api/v1/auth/refresh')
        .set(write)
        .set('Cookie', refreshToken)
        .expect(200);
      const deleteAccess = session.body.data.accessToken;
      const e = await db.user.findUniqueOrThrow({ where: { id: created.id } });

      await request(server)
        .delete('/api/v1/auth/me')
        .set(authHeader(deleteAccess))
        .send({})
        .expect(401)
        .expect(({ body }) => expect(body.error.code).toBe('REAUTH_REQUIRED'));
      await request(server)
        .delete('/api/v1/auth/me')
        .set(authHeader(deleteAccess))
        .send({ password: 'anything-long-enough' })
        .expect(401);

      const reauthStart = await request(server)
        .post('/api/v1/auth/oauth/github/start')
        .set(authHeader(deleteAccess))
        .send({ mode: 'reauth' })
        .expect(200);
      const reauthState = stateFromLocation(reauthStart.body.data.url);
      const reauthCallback = await request(server)
        .get(`/api/v1/auth/oauth/github/callback?code=new&state=${encodeURIComponent(reauthState)}`)
        .set('Cookie', oauthCookieFromStart(reauthStart))
        .expect(302);
      expect(reauthCallback.headers.location).toContain('/settings?reauth=complete');
      const reauthCookie = cookieValue(reauthCallback, 'gamelog_reauth');
      expect(reauthCookie).toContain('gamelog_reauth=');
      await request(server)
        .delete('/api/v1/auth/me')
        .set(authHeader(deleteAccess))
        .set('Cookie', reauthCookie)
        .send({})
        .expect(204);
      expect(await db.user.findUnique({ where: { id: e.id } })).toBeNull();
      oauth.exchange = originalExchange;
    }, 30_000);

    it('uploads avatars and banners with a local storage fallback and rejects invalid images', async () => {
      const avatar = await request(server)
        .post('/api/v1/users/me/avatar')
        .set(authHeader(access))
        .attach('image', png, { filename: 'avatar.png', contentType: 'image/png' })
        .expect(200);
      expect(avatar.body.data.provider).toBe('local');
      expect(avatar.body.data.url).toContain('/api/v1/uploads/avatars/');
      const avatarFile = avatar.body.data.url.split('/').pop();
      uploadedFiles.push(resolve(process.cwd(), '.local/uploads/avatars', avatarFile));
      const fetched = await request(server).get(new URL(avatar.body.data.url).pathname).expect(200);
      expect(fetched.headers['content-type']).toContain('image/png');

      const banner = await request(server)
        .post('/api/v1/users/me/banner')
        .set(authHeader(access))
        .attach('image', png, { filename: 'banner.png', contentType: 'image/png' })
        .expect(200);
      uploadedFiles.push(
        resolve(process.cwd(), '.local/uploads/banners', banner.body.data.url.split('/').pop()),
      );
      expect(banner.body.data.user.bannerUrl).toBe(banner.body.data.url);
      const profile = await request(server).get(`/api/v1/users/${username}`).expect(200);
      expect(profile.body.data.avatarUrl).toBe(avatar.body.data.url);
      expect(profile.body.data.bannerUrl).toBe(banner.body.data.url);

      await request(server)
        .post('/api/v1/users/me/avatar')
        .set(authHeader(access))
        .attach('image', Buffer.from('not an image'), {
          filename: 'bad.png',
          contentType: 'image/png',
        })
        .expect(400);
      await request(server)
        .post('/api/v1/users/me/avatar')
        .set(authHeader(access))
        .attach('image', Buffer.from('plain'), { filename: 'bad.txt', contentType: 'text/plain' })
        .expect(400);
      await request(server).post('/api/v1/users/me/avatar').set(authHeader(access)).expect(400);
    }, 20_000);

    it('supports favorite genres and platforms on profiles and preferences for notifications', async () => {
      const patched = await request(server)
        .patch('/api/v1/users/me')
        .set(authHeader(otherAccess))
        .send({ favoriteGenres: ['action', 'indie'], favoritePlatforms: ['PC', 'Switch'] })
        .expect(200);
      expect(patched.body.data).toMatchObject({
        favoriteGenres: ['action', 'indie'],
        favoritePlatforms: ['PC', 'Switch'],
      });
      const profile = await request(server).get(`/api/v1/users/g${prefix}`).expect(200);
      expect(profile.body.data.favoriteGenres).toEqual(['action', 'indie']);
      await request(server)
        .patch('/api/v1/users/me')
        .set(authHeader(otherAccess))
        .send({ favoriteGenres: ['Invalid Slug!'] })
        .expect(400);

      const prefs = await request(server)
        .get('/api/v1/notifications/preferences')
        .set(authHeader(otherAccess))
        .expect(200);
      expect(prefs.body.data).toMatchObject({ follow: true, releaseAlert: true });
      await request(server)
        .patch('/api/v1/notifications/preferences')
        .set(authHeader(access))
        .send({ follow: false })
        .expect(200)
        .expect(({ body }) => expect(body.data.follow).toBe(false));
      await request(server)
        .patch('/api/v1/notifications/preferences')
        .set(authHeader(otherAccess))
        .send({})
        .expect(400);
      // Follow notification now respects the disabled preference.
      await request(server)
        .put(`/api/v1/users/${userId}/follow`)
        .set(authHeader(otherAccess))
        .expect(200);
      expect(await db.notification.count({ where: { userId, kind: 'FOLLOW' } })).toBe(0);
      await request(server)
        .delete(`/api/v1/users/${userId}/follow`)
        .set(authHeader(otherAccess))
        .expect(204);
      await request(server).delete('/api/v1/users/me/avatar').set(authHeader(access)).expect(404);
    }, 20_000);

    it('mutes and unmutes users and hides muted activity from the feed', async () => {
      const login = await db.user.findUniqueOrThrow({ where: { id: otherId } });
      expect(login.email).toBe(`other-${email}`);
      // Re-enable follow notifications on the main user is not required for feed.
      await request(server)
        .put(`/api/v1/users/${otherId}/follow`)
        .set(authHeader(access))
        .expect(200);
      await request(server)
        .post('/api/v1/library')
        .set(authHeader(otherAccess))
        .send({ externalId: 810001, status: 'PLAYING' })
        .expect(201);
      await request(server)
        .patch(
          `/api/v1/library/${(await db.libraryEntry.findFirstOrThrow({ where: { userId: otherId, game: { rawgId: 810001 } } })).id}`,
        )
        .set(authHeader(otherAccess))
        .send({ version: 1, visibility: 'FOLLOWERS' })
        .expect(200);
      const before = await request(server).get('/api/v1/feed').set(authHeader(access)).expect(200);
      expect(
        before.body.data.items.some((item: { user: { id: string } }) => item.user.id === otherId),
      ).toBe(true);

      await request(server)
        .put(`/api/v1/users/${otherId}/mute`)
        .set(authHeader(access))
        .expect(204);
      await request(server)
        .put(`/api/v1/users/${otherId}/mute`)
        .set(authHeader(access))
        .expect(204);
      const mutes = await request(server)
        .get('/api/v1/social/mutes')
        .set(authHeader(access))
        .expect(200);
      expect(mutes.body.data).toHaveLength(1);
      const mutedProfile = await request(server)
        .get(`/api/v1/users/g${prefix}`)
        .set(authHeader(access))
        .expect(200);
      expect(mutedProfile.body.data.isMuted).toBe(true);
      const after = await request(server).get('/api/v1/feed').set(authHeader(access)).expect(200);
      expect(
        after.body.data.items.some((item: { user: { id: string } }) => item.user.id === otherId),
      ).toBe(false);
      await request(server).put(`/api/v1/users/${userId}/mute`).set(authHeader(access)).expect(400);
      await request(server)
        .delete(`/api/v1/users/${otherId}/mute`)
        .set(authHeader(access))
        .expect(204);
      const restored = await request(server)
        .get('/api/v1/feed')
        .set(authHeader(access))
        .expect(200);
      expect(
        restored.body.data.items.some((item: { user: { id: string } }) => item.user.id === otherId),
      ).toBe(true);
    }, 20_000);

    it('provides autocomplete, advanced filters, saved searches, and search history', async () => {
      const auto = await request(server).get('/api/v1/games/autocomplete?q=Auto').expect(200);
      expect(auto.body.data.results.map((item: { externalId: number }) => item.externalId)).toEqual(
        [810001, 810002],
      );
      expect(auto.body.data.results[0]).not.toHaveProperty('description');
      const filtered = await request(server)
        .get(
          '/api/v1/games?minRating=4&maxRating=5&developers=alpha-studio&publishers=alpha-publishing&tags=singleplayer',
        )
        .expect(200);
      expect(filtered.body.data.results).toHaveLength(1);
      expect(filtered.body.data.results[0].externalId).toBe(810001);
      const lastCall = listCalls[listCalls.length - 1];
      expect(lastCall).toMatchObject({
        developers: 'alpha-studio',
        publishers: 'alpha-publishing',
        tags: 'singleplayer',
      });

      const saved = await request(server)
        .post('/api/v1/search/saved')
        .set(authHeader(access))
        .send({ name: 'High rated action', query: { genres: 'action', minRating: 4 } })
        .expect(201);
      const savedList = await request(server)
        .get('/api/v1/search/saved')
        .set(authHeader(access))
        .expect(200);
      expect(savedList.body.data[0].name).toBe('High rated action');
      await request(server)
        .delete(`/api/v1/search/saved/${saved.body.data.id}`)
        .set(authHeader(access))
        .expect(204);
      await request(server)
        .delete(`/api/v1/search/saved/${saved.body.data.id}`)
        .set(authHeader(access))
        .expect(404);

      await request(server)
        .post('/api/v1/search/history')
        .set(authHeader(access))
        .send({ query: 'portal' })
        .expect(201);
      await request(server)
        .post('/api/v1/search/history')
        .set(authHeader(access))
        .send({ query: 'hades' })
        .expect(201);
      await request(server)
        .post('/api/v1/search/history')
        .set(authHeader(access))
        .send({ query: 'portal' })
        .expect(201);
      const history = await request(server)
        .get('/api/v1/search/history')
        .set(authHeader(access))
        .expect(200);
      expect(history.body.data.map((item: { query: string }) => item.query)).toEqual([
        'portal',
        'hades',
      ]);
      await request(server).delete('/api/v1/search/history').set(authHeader(access)).expect(204);
      expect(
        (await request(server).get('/api/v1/search/history').set(authHeader(access)).expect(200))
          .body.data,
      ).toHaveLength(0);
    }, 20_000);

    it('serves journal, calendar, milestones, and rating activity events', async () => {
      const created = await request(server)
        .post('/api/v1/library')
        .set(authHeader(access))
        .send({ externalId: 810002, status: 'PLAYING' })
        .expect(201);
      entryId = created.body.data.id;
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(authHeader(access))
        .send({ version: 1, ratingHalf: 8 })
        .expect(200);
      expect(await db.activityEvent.count({ where: { userId, kind: 'RATING_SUBMITTED' } })).toBe(1);
      const session = await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(authHeader(access))
        .send({
          playedAt: new Date(Date.now() - 60_000).toISOString(),
          durationMin: 45,
          platform: 'Switch',
          progress: 100,
          milestone: 'Finished the campaign',
        })
        .expect(201);
      expect(session.body.data.milestone).toBe('Finished the campaign');
      expect(await db.activityEvent.count({ where: { userId, kind: 'GAMEPLAY_MILESTONE' } })).toBe(
        1,
      );

      const today = new Date();
      const from = new Date(today.getTime() - 2 * 86400000).toISOString().slice(0, 10);
      const to = new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
      const journal = await request(server)
        .get(`/api/v1/journal?from=${from}&to=${to}&timeZone=UTC`)
        .set(authHeader(access))
        .expect(200);
      expect(journal.body.data).toMatchObject({ sessionCount: 1, totalMinutes: 45 });
      expect(journal.body.data.milestones[0].milestone).toBe('Finished the campaign');
      expect(journal.body.data.sessions[0].game).toMatchObject({ rawgId: 810002 });
      const month = today.toISOString().slice(0, 7);
      const calendar = await request(server)
        .get(`/api/v1/journal/calendar?month=${month}&timeZone=UTC`)
        .set(authHeader(access))
        .expect(200);
      expect(calendar.body.data.daysInMonth).toBeGreaterThanOrEqual(28);
      expect(calendar.body.data.days[0]).toMatchObject({ sessions: 1, minutes: 45 });
      expect(calendar.body.data.days[0].games).toContain('Autocomplete Beta');
    }, 20_000);

    it('sends wishlist release alerts once, respects preferences, and tracks background jobs', async () => {
      const releaseGame = await db.game.upsert({
        where: { rawgId: 810003 },
        create: {
          rawgId: 810003,
          name: 'Upcoming Release',
          releasedAt: new Date(Date.now() + 2 * 86400000),
        },
        update: { releasedAt: new Date(Date.now() + 2 * 86400000) },
      });
      await db.libraryEntry.create({
        data: { userId, gameId: releaseGame.id, status: 'WISHLIST' },
      });
      const first = await runReleaseAlerts(db, new Date(), 7);
      expect(first.created).toBeGreaterThanOrEqual(1);
      const second = await runReleaseAlerts(db, new Date(), 7);
      expect(second.created).toBe(0);
      const alert = await db.notification.findFirst({ where: { userId, kind: 'RELEASE_ALERT' } });
      expect(alert?.data).toMatchObject({ rawgId: 810003, name: 'Upcoming Release' });

      // Disabled preference suppresses the alert for another user.
      await db.libraryEntry.create({
        data: { userId: otherId, gameId: releaseGame.id, status: 'WISHLIST' },
      });
      await db.user.update({ where: { id: otherId }, data: { notifyReleaseAlert: false } });
      const before = await db.notification.count({
        where: { userId: otherId, kind: 'RELEASE_ALERT' },
      });
      await runReleaseAlerts(db, new Date(), 7);
      expect(
        await db.notification.count({ where: { userId: otherId, kind: 'RELEASE_ALERT' } }),
      ).toBe(before);

      const processor = createJobProcessor({
        db,
        mailer: { ...mailer, async sendEmail() {} },
        provider,
        releaseDays: 7,
      });
      const aggregate = (await processor('analytics-aggregate', {})) as { users: number };
      expect(aggregate.users).toBeGreaterThanOrEqual(2);
      const metadataProcessor = createJobProcessor({ db });
      expect(await metadataProcessor('metadata-refresh', {})).toMatchObject({
        skipped: 'provider-not-configured',
      });
      expect(await processor('recommendations-generated', {})).toMatchObject({
        users: expect.any(Number),
      });
      expect(
        await processor('email-delivery', { to: 'x@example.test', subject: 'Hi', text: 'Body' }),
      ).toEqual({
        sent: 1,
      });
      await expect(processor('email-delivery', {})).rejects.toThrow();
      await expect(processor('unknown-job', {})).rejects.toThrow('Unknown job');

      const jobId = `job-${prefix}`;
      const firstRun = await runTrackedJob(db, `test-${prefix}-ok`, { jobId }, async () => ({
        ok: true,
      }));
      expect(firstRun).toEqual({ skipped: false, result: { ok: true } });
      const duplicate = await runTrackedJob(db, `test-${prefix}-ok`, { jobId }, async () => ({
        ok: false,
      }));
      expect(duplicate).toEqual({ skipped: true });
      await expect(
        runTrackedJob(db, `test-${prefix}-fail`, {}, async () => {
          throw new Error('synthetic job failure');
        }),
      ).rejects.toThrow('synthetic job failure');
      const failed = await db.jobRun.findFirst({
        where: { name: `test-${prefix}-fail`, status: 'FAILED' },
      });
      expect(failed?.error).toBe('synthetic job failure');
      const completed = await db.jobRun.findFirst({ where: { jobId } });
      expect(completed?.status).toBe('COMPLETED');

      // Queue scheduling configuration is deterministic and idempotent.
      const scheduled: unknown[] = [];
      const fakeQueue = {
        async upsertJobScheduler(id: string, repeat: unknown, job: unknown) {
          scheduled.push({ id, repeat, job });
          return {};
        },
      };
      await registerSchedules(fakeQueue as never);
      expect(scheduled).toHaveLength(SCHEDULED_JOBS.length);
      expect(SCHEDULED_JOBS.map((job) => job.name)).toContain('release-alerts');
      expect(redisConnectionOptions('redis://:pass@redis.example:6380/2')).toMatchObject({
        host: 'redis.example',
        port: 6380,
        password: 'pass',
        db: 2,
      });
    }, 30_000);
  });
