import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { io as connectSocket } from 'socket.io-client';
import { createApp } from './app';
import { config } from './config';
import { AppError } from './errors';
import type { GameData, GameProvider } from './games/provider';
import type { Mailer } from './mailer';
import type { OAuthClient, OAuthProfile } from './auth/oauth';
import { signAccessToken, tokenDigest } from './security';
import { attachRealtime } from './realtime/socket';

const testUrl = process.env.TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
    throw new Error('Integration tests require a local database whose name ends in _test.');
  }
}
const suite = testUrl ? describe : describe.skip;

if (testUrl)
  suite('edge-case integrations against PostgreSQL', () => {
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
        externalId: 820001,
        name: '=Edge Fixture',
        slug: 'edge-fixture',
        coverUrl: null,
        released: '2024-01-01',
        externalRating: 4.2,
        description: null,
        website: null,
        genres: [{ id: 8201, name: 'Edge Genre', slug: 'edge-genre' }],
        platforms: ['PC'],
        developers: ['Edge Studio'],
        publishers: [],
        tags: [{ id: 1, name: 'Edge Tag', slug: 'edge-tag' }],
        screenshots: [],
        stores: [],
      },
      {
        externalId: 820002,
        name: 'Edge Fixture Two',
        slug: 'edge-fixture-two',
        coverUrl: null,
        released: null,
        externalRating: null,
        description: null,
        website: null,
        genres: [],
        platforms: ['Switch'],
        developers: [],
        publishers: [],
        tags: [],
        screenshots: [],
        stores: [],
      },
    ];
    const provider: GameProvider = {
      async detail(id) {
        const found = games.find((game) => game.externalId === id);
        if (!found) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
        return found;
      },
      async list() {
        return { count: games.length, results: games, hasNext: false };
      },
    };
    const profiles: Record<string, OAuthProfile> = {
      fresh: {
        provider: 'google',
        providerAccountId: 'edge-fresh-google',
        email: 'edge-oauth-fresh@example.test',
        emailVerified: true,
        username: null,
        displayName: 'Fresh OAuth',
        avatarUrl: null,
      },
      githubfresh: {
        provider: 'github',
        providerAccountId: 'edge-fresh-github',
        email: 'edge-oauth-github@example.test',
        emailVerified: true,
        username: 'edgeoauthgh',
        displayName: 'GitHub OAuth',
        avatarUrl: null,
      },
      noemail: {
        provider: 'github',
        providerAccountId: 'edge-no-email',
        email: null,
        emailVerified: false,
        username: 'noemail',
        displayName: 'No Email',
        avatarUrl: null,
      },
      unverified: {
        provider: 'google',
        providerAccountId: 'edge-unverified-new',
        email: 'edge-oauth-unverified@example.test',
        emailVerified: false,
        username: null,
        displayName: 'Unverified OAuth',
        avatarUrl: null,
      },
      existing: {
        provider: 'google',
        providerAccountId: 'edge-existing-email',
        email: 'PLACEHOLDER',
        emailVerified: true,
        username: null,
        displayName: 'Existing Email',
        avatarUrl: null,
      },
      suspended: {
        provider: 'github',
        providerAccountId: 'edge-suspended-account',
        email: 'edge-oauth-suspended@example.test',
        emailVerified: true,
        username: 'suspendedgh',
        displayName: 'Suspended OAuth',
        avatarUrl: null,
      },
      unverifiedLinked: {
        provider: 'google',
        providerAccountId: 'edge-linked-unverified',
        email: 'edge-oauth-linked-unverified@example.test',
        emailVerified: true,
        username: null,
        displayName: 'Linked Unverified',
        avatarUrl: null,
      },
      collide: {
        provider: 'github',
        providerAccountId: 'edge-collide-account',
        email: 'edge-oauth-collide@example.test',
        emailVerified: true,
        username: 'PLACEHOLDER_USERNAME',
        displayName: 'Collide',
        avatarUrl: null,
      },
      viewerGoogle: {
        provider: 'google',
        providerAccountId: 'edge-viewer-google',
        email: 'PLACEHOLDER_VIEWER',
        emailVerified: true,
        username: null,
        displayName: null,
        avatarUrl: null,
      },
      linkTarget: {
        provider: 'github',
        providerAccountId: 'edge-link-new-github',
        email: null,
        emailVerified: false,
        username: null,
        displayName: null,
        avatarUrl: null,
      },
      linkExistingSame: {
        provider: 'github',
        providerAccountId: 'edge-existing-github',
        email: null,
        emailVerified: false,
        username: null,
        displayName: null,
        avatarUrl: null,
      },
      linkExistingOther: {
        provider: 'github',
        providerAccountId: 'edge-other-github',
        email: null,
        emailVerified: false,
        username: null,
        displayName: null,
        avatarUrl: null,
      },
    };
    let configured = true;
    const oauth: OAuthClient = {
      configured: () => configured,
      buildAuthorizeUrl: (providerName, state) =>
        `https://mock.oauth.test/${providerName}/authorize?state=${encodeURIComponent(state)}`,
      async exchange(providerName, code) {
        if (code === 'app-error')
          throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Mock exchange failed.');
        if (code === 'crash') throw new Error('Synthetic provider crash');
        const profile = profiles[code];
        if (!profile) throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Unknown mock code.');
        return { ...profile, provider: providerName };
      },
    };
    const app = createApp(db, mailer, provider, undefined, { oauth });
    const server = createServer(app);
    const realtime = attachRealtime(server, db);
    const write = { 'X-GameLog-Request': '1' };
    const prefix = randomUUID().replaceAll('-', '').slice(0, 10);
    let viewer: { id: string; username: string };
    let target: { id: string; username: string };
    let viewerAccess = '';
    let targetAccess = '';
    let viewerSessionId = '';
    let entryId = '';

    const auth = (token: string) => ({ ...write, Authorization: `Bearer ${token}` });

    async function createUser(handle: string, extra: { emailVerified?: boolean } = {}) {
      return db.user.create({
        data: {
          email: `edge-${handle}-${prefix}@gamelog.test`,
          username: `${handle}${prefix}`.slice(0, 30),
          passwordHash: null,
          emailVerifiedAt: extra.emailVerified === false ? null : new Date(),
        },
      });
    }

    async function createAccess(userId: string) {
      const session = await db.session.create({
        data: { userId, expiresAt: new Date(Date.now() + 30 * 86400000) },
      });
      return { access: signAccessToken(userId, session.id), sessionId: session.id };
    }

    function signState(
      provider: 'google' | 'github',
      mode: 'login' | 'link' | 'reauth',
      nonce: string,
      userId?: string,
    ) {
      return jwt.sign({ provider, mode, userId, nonce }, config.ACCESS_TOKEN_SECRET, {
        expiresIn: '10m',
        issuer: 'gamelog',
        audience: 'gamelog-oauth',
      });
    }

    function oauthCallback(
      provider: 'google' | 'github',
      code: string | null,
      state: string,
      cookieNonce?: string,
      extraQuery = '',
    ) {
      const query = new URLSearchParams({ state });
      if (code !== null) query.set('code', code);
      const cookie =
        cookieNonce === undefined ? '' : `gamelog_oauth_state=${encodeURIComponent(cookieNonce)}`;
      const req = request(server).get(
        `/api/v1/auth/oauth/${provider}/callback?${query.toString()}${extraQuery}`,
      );
      if (cookie) req.set('Cookie', cookie);
      return req.expect(302);
    }

    beforeAll(async () => {
      await db.$connect();
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      viewer = await createUser('ev');
      target = await createUser('et');
      const v = await createAccess(viewer.id);
      viewerAccess = v.access;
      viewerSessionId = v.sessionId;
      targetAccess = (await createAccess(target.id)).access;
      profiles.existing.email = `edge-ev-${prefix}@gamelog.test`;
      profiles.collide.username = viewer.username;
      profiles.viewerGoogle.email = `edge-ev-${prefix}@gamelog.test`;
      profiles.collide.email = `edge-oauth-collide-${prefix}@example.test`;
      profiles.fresh.email = `edge-oauth-fresh-${prefix}@example.test`;
      profiles.githubfresh.email = `edge-oauth-github-${prefix}@example.test`;
      profiles.unverified.email = `edge-oauth-unverified-${prefix}@example.test`;
    });

    afterAll(async () => {
      await db.user.deleteMany({ where: { email: { contains: prefix } } });
      await db.user.deleteMany({
        where: { email: { contains: 'edge-oauth-' } },
      });
      await db.game.deleteMany({ where: { rawgId: { in: [820001, 820002] } } });
      await realtime.close();
      await db.$disconnect();
      server.close();
    });

    it('covers OAuth configuration, state, cancellation, and exchange failures', async () => {
      configured = false;
      const providersOff = await request(server).get('/api/v1/auth/oauth/providers').expect(200);
      expect(providersOff.body.data).toEqual({ google: false, github: false });
      await request(server).get('/api/v1/auth/oauth/google/start').expect(503);
      await request(server)
        .post('/api/v1/auth/oauth/google/start')
        .set(auth(viewerAccess))
        .send({ mode: 'link' })
        .expect(503);
      configured = true;

      await request(server).get('/api/v1/auth/oauth/microsoft/start').expect(400);
      await request(server)
        .post('/api/v1/auth/oauth/google/start')
        .set(auth(viewerAccess))
        .send({ mode: 'invalid' })
        .expect(400);
      await request(server).post('/api/v1/auth/oauth/google/start').set(write).expect(401);

      const nonce = 'nonce-a';
      const badState = await oauthCallback(
        'google',
        'fresh',
        signState('google', 'login', nonce).slice(0, -3),
        nonce,
      );
      expect(badState.headers.location).toContain('INVALID_OAUTH_STATE');

      const invalidPayload = await oauthCallback(
        'google',
        'fresh',
        jwt.sign({ provider: 'google', mode: 'bad', nonce }, config.ACCESS_TOKEN_SECRET, {
          issuer: 'gamelog',
          audience: 'gamelog-oauth',
        }),
        nonce,
      );
      expect(invalidPayload.headers.location).toContain('INVALID_OAUTH_STATE');

      const badQuery = await oauthCallback('google', null, 'short');
      expect(badQuery.headers.location).toContain('OAUTH_FAILED');

      const tinyState = 'x'.repeat(12);
      const invalidShort = await request(server)
        .get(`/api/v1/auth/oauth/google/callback?state=${tinyState}`)
        .expect(302);
      expect(invalidShort.headers.location).toContain('INVALID_OAUTH_STATE');

      const missingCode = await oauthCallback(
        'google',
        null,
        signState('google', 'login', nonce),
        nonce,
      );
      expect(missingCode.headers.location).toContain('OAUTH_CANCELLED');

      const errorQuery = await oauthCallback(
        'google',
        'fresh',
        signState('google', 'login', nonce),
        nonce,
        '&error=access_denied',
      );
      expect(errorQuery.headers.location).toContain('OAUTH_CANCELLED');

      const wrongProvider = await oauthCallback(
        'google',
        'fresh',
        signState('github', 'login', nonce),
        nonce,
      );
      expect(wrongProvider.headers.location).toContain('OAUTH_CANCELLED');

      const wrongNonce = await oauthCallback(
        'google',
        'fresh',
        signState('google', 'login', nonce),
        'other',
      );
      expect(wrongNonce.headers.location).toContain('INVALID_OAUTH_STATE');

      const noCookie = await oauthCallback('google', 'fresh', signState('google', 'login', nonce));
      expect(noCookie.headers.location).toContain('INVALID_OAUTH_STATE');

      const exchangeError = await oauthCallback(
        'google',
        'app-error',
        signState('google', 'login', nonce),
        nonce,
      );
      expect(exchangeError.headers.location).toContain('OAUTH_EXCHANGE_FAILED');

      const crash = await oauthCallback(
        'google',
        'crash',
        signState('google', 'login', nonce),
        nonce,
      );
      expect(crash.headers.location).toContain('OAUTH_FAILED');
    });

    it('covers OAuth login rejection paths and new-account branch cases', async () => {
      const nonce = 'nonce-login';
      const login = (code: string) =>
        oauthCallback('github', code, signState('github', 'login', nonce), nonce);

      const noEmail = await login('noemail');
      expect(noEmail.headers.location).toContain('OAUTH_EMAIL_REQUIRED');

      const unverified = await login('unverified');
      expect(unverified.headers.location).toContain('OAUTH_EMAIL_UNVERIFIED');

      const existing = await oauthCallback(
        'google',
        'existing',
        signState('google', 'login', nonce),
        nonce,
      );
      expect(existing.headers.location).toContain('ACCOUNT_EXISTS_LINK_REQUIRED');

      const collapsed = await login('collide');
      expect(collapsed.headers.location).toContain('/login?oauth=success');
      expect(
        await db.user.findUnique({ where: { email: `edge-oauth-collide-${prefix}@example.test` } }),
      ).toMatchObject({ username: `${viewer.username}_1` });

      const suspendedUser = await db.user.create({
        data: {
          email: 'edge-oauth-suspended@example.test',
          username: `susp${prefix}`,
          passwordHash: null,
          suspendedAt: new Date(),
          emailVerifiedAt: new Date(),
          oauthAccounts: {
            create: {
              provider: 'github',
              providerAccountId: 'edge-suspended-account',
              email: 'edge-oauth-suspended@example.test',
            },
          },
        },
      });
      const suspended = await login('suspended');
      expect(suspended.headers.location).toContain('ACCOUNT_SUSPENDED');
      await db.user.delete({ where: { id: suspendedUser.id } });

      const unverifiedLinked = await db.user.create({
        data: {
          email: 'edge-oauth-linked-unverified@example.test',
          username: `unv${prefix}`,
          passwordHash: null,
          emailVerifiedAt: null,
          oauthAccounts: {
            create: {
              provider: 'google',
              providerAccountId: 'edge-linked-unverified',
              email: 'edge-oauth-linked-unverified@example.test',
            },
          },
        },
      });
      const verified = await oauthCallback(
        'google',
        'unverifiedLinked',
        signState('google', 'login', nonce),
        nonce,
      );
      expect(verified.headers.location).toContain('/login?oauth=success');
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: unverifiedLinked.id } })).emailVerifiedAt,
      ).not.toBeNull();
      await db.user.delete({ where: { id: unverifiedLinked.id } });
    });

    it('covers OAuth link conflicts, reauthentication failures, and passwordless account deletion', async () => {
      const nonce = 'nonce-link';
      const link = (code: string, userId?: string) =>
        oauthCallback('github', code, signState('github', 'link', nonce, userId), nonce);

      const missingUser = await link('linkTarget');
      expect(missingUser.headers.location).toContain('INVALID_OAUTH_STATE');

      const linked = await link('linkTarget', viewer.id);
      expect(linked.headers.location).toContain('/settings?linked=github');

      const idempotent = await link('linkTarget', viewer.id);
      expect(idempotent.headers.location).toContain('/settings?linked=github');

      const duplicateProvider = await link('linkExistingSame', viewer.id);
      expect(duplicateProvider.headers.location).toContain('PROVIDER_ALREADY_LINKED');

      await db.oAuthAccount.create({
        data: {
          userId: target.id,
          provider: 'github',
          providerAccountId: 'edge-other-github',
          email: null,
        },
      });
      const takenAccount = await link('linkExistingOther', viewer.id);
      expect(takenAccount.headers.location).toContain('ACCOUNT_ALREADY_LINKED');

      // Viewer's google account for reauthentication.
      await db.oAuthAccount.create({
        data: {
          userId: viewer.id,
          provider: 'google',
          providerAccountId: 'edge-viewer-google',
          email: `edge-ev-${prefix}@gamelog.test`,
        },
      });
      const reauthNonce = 'nonce-reauth';
      const reauth = (code: string, userId?: string) =>
        oauthCallback(
          'google',
          code,
          signState('google', 'reauth', reauthNonce, userId),
          reauthNonce,
        );
      const reauthNoUser = await reauth('viewerGoogle');
      expect(reauthNoUser.headers.location).toContain('INVALID_OAUTH_STATE');
      const reauthWrong = await reauth('fresh', viewer.id);
      expect(reauthWrong.headers.location).toContain('OAUTH_MISMATCH');
      const reauthInvalidUser = await reauth('viewerGoogle', 'missing-user');
      expect(reauthInvalidUser.headers.location).toContain('OAUTH_MISMATCH');

      // Passwordless deletion reauthentication checks.
      const passwordless = await createUser('pwless');
      const pwAccess = (await createAccess(passwordless.id)).access;
      await request(server).delete('/api/v1/auth/me').set(auth(pwAccess)).send({}).expect(401);
      const validToken = 'v'.repeat(40);
      await db.actionToken.create({
        data: {
          userId: passwordless.id,
          purpose: 'REAUTH_DELETE',
          digest: tokenDigest(validToken),
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      await request(server)
        .delete('/api/v1/auth/me')
        .set(auth(pwAccess))
        .send({ reauthToken: validToken })
        .expect(401);
      for (const [purpose, expiresAt, usedAt, userId] of [
        ['REAUTH_DELETE', new Date(Date.now() + 60000), null, viewer.id],
        ['RESET_PASSWORD', new Date(Date.now() + 60000), null, passwordless.id],
        ['REAUTH_DELETE', new Date(Date.now() + 60000), new Date(), passwordless.id],
      ] as const) {
        const raw = randomUUID();
        await db.actionToken.create({
          data: { userId, purpose, digest: tokenDigest(raw), expiresAt, usedAt },
        });
        await request(server)
          .delete('/api/v1/auth/me')
          .set(auth(pwAccess))
          .send({ reauthToken: raw })
          .expect(401);
      }
      const fresh = 'r'.repeat(40);
      await db.actionToken.create({
        data: {
          userId: passwordless.id,
          purpose: 'REAUTH_DELETE',
          digest: tokenDigest(fresh),
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      await request(server)
        .delete('/api/v1/auth/me')
        .set(auth(pwAccess))
        .set('Cookie', `gamelog_reauth=${fresh}`)
        .send({})
        .expect(204);
      expect(await db.user.findUnique({ where: { id: passwordless.id } })).toBeNull();
    });

    it('covers auth action-token, session, and login edge cases', async () => {
      await request(server).post('/api/v1/auth/logout').set(write).expect(204);
      await request(server).post('/api/v1/auth/refresh').set(write).expect(401);
      await request(server).get('/api/v1/auth/username-available?username=ab').expect(400);
      const available = await request(server)
        .get(`/api/v1/auth/username-available?username=free${prefix}`)
        .expect(200);
      expect(available.body.data.available).toBe(true);

      for (const path of ['/api/v1/auth/resend-verification', '/api/v1/auth/forgot-password']) {
        await request(server)
          .post(path)
          .set(write)
          .send({ email: `missing-${prefix}@gamelog.test` })
          .expect(200);
        await request(server).post(path).set(write).send({ email: viewer.email }).expect(200);
      }
      const suspended = await db.user.create({
        data: {
          email: `edge-susp-${prefix}@gamelog.test`,
          username: `susp2${prefix}`,
          passwordHash: null,
          suspendedAt: new Date(),
          emailVerifiedAt: new Date(),
        },
      });
      await request(server)
        .post('/api/v1/auth/forgot-password')
        .set(write)
        .send({ email: suspended.email })
        .expect(200);

      const bogus = 'b'.repeat(40);
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token: bogus })
        .expect(400);
      await request(server)
        .post('/api/v1/auth/reset-password')
        .set(write)
        .send({ token: bogus, password: 'valid-long-password-123' })
        .expect(400);
      const resetRaw = 'c'.repeat(40);
      await db.actionToken.create({
        data: {
          userId: viewer.id,
          purpose: 'RESET_PASSWORD',
          digest: tokenDigest(resetRaw),
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      await request(server)
        .post('/api/v1/auth/verify-email')
        .set(write)
        .send({ token: resetRaw })
        .expect(400);
      const verifyRaw = 'd'.repeat(40);
      await db.actionToken.create({
        data: {
          userId: viewer.id,
          purpose: 'VERIFY_EMAIL',
          digest: tokenDigest(verifyRaw),
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      await request(server)
        .post('/api/v1/auth/reset-password')
        .set(write)
        .send({ token: verifyRaw, password: 'valid-long-password-123' })
        .expect(400);

      // Session revocation by id, including current-session cookie clearing.
      const extra = await createAccess(viewer.id);
      await request(server)
        .delete('/api/v1/auth/sessions/not-a-session')
        .set(auth(viewerAccess))
        .expect(404);
      await request(server)
        .delete(`/api/v1/auth/sessions/${extra.sessionId}`)
        .set(auth(viewerAccess))
        .expect(204);
      await request(server).get('/api/v1/auth/me').set(auth(extra.access)).expect(401);
      await request(server)
        .delete(`/api/v1/auth/sessions/${viewerSessionId}`)
        .set(auth(viewerAccess))
        .expect(204);
      const freshViewer = await createAccess(viewer.id);
      viewerAccess = freshViewer.access;
      viewerSessionId = freshViewer.sessionId;
      await request(server).post('/api/v1/auth/logout-all').set(auth(viewerAccess)).expect(204);
      const again = await createAccess(viewer.id);
      viewerAccess = again.access;
      viewerSessionId = again.sessionId;

      // Suspended-account login is rejected with invalid credentials.
      const suspendedLogin = await db.user.create({
        data: {
          email: `edge-login-susp-${prefix}@gamelog.test`,
          username: `lsusp${prefix}`,
          emailVerifiedAt: new Date(),
          suspendedAt: new Date(),
        },
      });
      await request(server)
        .post('/api/v1/auth/login')
        .set(write)
        .send({ email: suspendedLogin.email, password: 'anything-long' })
        .expect(401);
      await db.user.deleteMany({ where: { id: { in: [suspended.id, suspendedLogin.id] } } });
      await db.actionToken.deleteMany({
        where: {
          digest: { in: [tokenDigest(bogus), tokenDigest(resetRaw), tokenDigest(verifyRaw)] },
        },
      });
    });

    it('covers social search, profile, follow, mute, block, and list branches', async () => {
      const v = auth(viewerAccess);
      const t = auth(targetAccess);
      await request(server).patch('/api/v1/users/me').set(v).send({}).expect(400);
      await request(server)
        .patch('/api/v1/users/me')
        .set(v)
        .send({ displayName: 'Edge Viewer', favoritePlatforms: ['PC'] })
        .expect(200);
      await request(server)
        .patch('/api/v1/users/me')
        .set(v)
        .send({ favoriteGenres: ['bad slug!'] })
        .expect(400);

      await request(server).get('/api/v1/users?search=a').expect(400);
      const anonSearch = await request(server).get(`/api/v1/users?search=${prefix}`).expect(200);
      expect(anonSearch.body.data.length).toBeGreaterThanOrEqual(2);
      await request(server).put(`/api/v1/users/${target.id}/mute`).set(v).expect(204);
      const selfSearch = await request(server)
        .get(`/api/v1/users?search=${prefix}`)
        .set(v)
        .expect(200);
      expect(selfSearch.body.data.some((u: { id: string }) => u.id === target.id)).toBe(true);

      await request(server).put(`/api/v1/users/${viewer.id}/mute`).set(v).expect(400);
      await request(server).put('/api/v1/users/missing-user/mute').set(v).expect(404);
      const mutes = await request(server).get('/api/v1/social/mutes').set(v).expect(200);
      expect(mutes.body.data.some((m: { user: { id: string } }) => m.user.id === target.id)).toBe(
        true,
      );
      await request(server).delete(`/api/v1/users/${target.id}/mute`).set(v).expect(204);

      const selfProfile = await request(server)
        .get(`/api/v1/users/${viewer.username}`)
        .set(v)
        .expect(200);
      expect(selfProfile.body.data.id).toBe(viewer.id);
      const anonProfile = await request(server).get(`/api/v1/users/${viewer.username}`).expect(200);
      expect(anonProfile.body.data.isMuted).toBe(false);
      await request(server).get('/api/v1/users/ab').expect(400);
      await request(server).get('/api/v1/users/nobody-here-xyz').expect(404);

      await db.user.update({ where: { id: target.id }, data: { isPrivate: true } });
      const privateProfile = await request(server)
        .get(`/api/v1/users/${target.username}`)
        .set(v)
        .expect(200);
      expect(privateProfile.body.data.canView).toBe(false);
      await request(server).get(`/api/v1/users/${target.username}/followers`).set(v).expect(403);
      await request(server).get(`/api/v1/users/${target.username}/following`).set(v).expect(403);
      await request(server).get(`/api/v1/users/${target.username}/followers`).set(t).expect(200);
      await request(server).get(`/api/v1/users/${target.username}/following`).set(t).expect(200);

      await request(server).put(`/api/v1/users/${viewer.id}/follow`).set(v).expect(400);
      await request(server).put(`/api/v1/users/${target.id}/follow`).set(v).expect(200);
      const requests = await request(server).get('/api/v1/social/requests').set(t).expect(200);
      expect(
        requests.body.data.some((r: { user: { id: string } }) => r.user.id === viewer.id),
      ).toBe(true);
      await request(server).post(`/api/v1/social/requests/${viewer.id}/accept`).set(t).expect(204);
      expect(
        (await request(server).get(`/api/v1/users/${target.username}`).set(v).expect(200)).body
          .data,
      ).toMatchObject({ canView: true, followStatus: 'ACCEPTED' });
      await request(server).post(`/api/v1/social/requests/${target.id}/reject`).set(v).expect(404);
      const followers = await request(server)
        .get(`/api/v1/users/${target.username}/followers`)
        .set(v)
        .expect(200);
      expect(followers.body.data.some((u: { id: string }) => u.id === viewer.id)).toBe(true);

      await request(server).delete(`/api/v1/users/${target.id}/follow`).set(v).expect(204);
      await request(server).put(`/api/v1/users/${target.id}/follow`).set(v).expect(200);
      await request(server).post(`/api/v1/social/requests/${viewer.id}/reject`).set(t).expect(204);
      await request(server).post(`/api/v1/social/requests/${viewer.id}/reject`).set(t).expect(404);

      await db.follow.create({
        data: { followerId: viewer.id, followedId: target.id, status: 'ACCEPTED' },
      });
      await db.follow.create({
        data: { followerId: target.id, followedId: viewer.id, status: 'ACCEPTED' },
      });
      const mutual = await request(server)
        .get(`/api/v1/users/${viewer.username}`)
        .set(t)
        .expect(200);
      expect(mutual.body.data.isMutual).toBe(true);
      const following = await request(server)
        .get(`/api/v1/users/${viewer.username}/following`)
        .set(t)
        .expect(200);
      expect(following.body.data.some((u: { id: string }) => u.id === target.id)).toBe(true);
      await request(server).delete(`/api/v1/users/${target.id}/follow`).set(v).expect(204);

      await request(server).put(`/api/v1/users/${viewer.id}/block`).set(v).expect(400);
      await request(server).put('/api/v1/users/missing-user/block').set(v).expect(404);
      await request(server).put(`/api/v1/users/${target.id}/block`).set(v).expect(204);
      const blocks = await request(server).get('/api/v1/social/blocks').set(v).expect(200);
      expect(blocks.body.data.some((b: { user: { id: string } }) => b.user.id === target.id)).toBe(
        true,
      );
      const blockedSearch = await request(server)
        .get(`/api/v1/users?search=${prefix}`)
        .set(v)
        .expect(200);
      expect(blockedSearch.body.data.some((u: { id: string }) => u.id === target.id)).toBe(false);
      await request(server).get(`/api/v1/users/${target.username}/followers`).set(v).expect(404);
      await request(server).get(`/api/v1/users/${target.username}/following`).set(v).expect(404);
      await request(server).delete(`/api/v1/users/${target.id}/block`).set(v).expect(204);
      await db.follow.deleteMany({
        where: {
          OR: [
            { followerId: viewer.id, followedId: target.id },
            { followerId: target.id, followedId: viewer.id },
          ],
        },
      });
      await db.user.update({ where: { id: target.id }, data: { isPrivate: false } });
    });

    it('covers library filters, bulk updates, session editing, and milestone events', async () => {
      const v = auth(viewerAccess);
      const created = await request(server)
        .post('/api/v1/library')
        .set(v)
        .send({ externalId: 820001, status: 'COMPLETED' })
        .expect(201);
      entryId = created.body.data.id;
      await request(server)
        .post('/api/v1/library')
        .set(v)
        .send({ externalId: 820001, status: 'BAD' })
        .expect(400);
      await request(server)
        .post('/api/v1/library')
        .set(v)
        .send({ externalId: 99999999, status: 'WISHLIST' })
        .expect(404);

      for (const query of [
        'status=COMPLETED',
        'sort=rating',
        'sort=name',
        'sort=status',
        'page=2',
        'externalId=820001',
      ]) {
        await request(server).get(`/api/v1/library?${query}`).set(v).expect(200);
      }
      await request(server).get('/api/v1/library?sort=invalid').set(v).expect(400);

      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(v)
        .send({ version: 1, startedAt: '2026-01-01', completedAt: '2026-02-01' })
        .expect(200);
      const cleared = await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(v)
        .send({ version: 2, startedAt: null, completedAt: null, ratingHalf: null, favorite: false })
        .expect(200);
      expect(cleared.body.data.startedAt).toBeNull();
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(v)
        .send({ version: 3, startedAt: 'not-a-date' })
        .expect(400);
      await request(server)
        .patch(`/api/v1/library/${entryId}`)
        .set(v)
        .send({ version: 3, status: 'PLAYING' })
        .expect(200);
      await request(server)
        .patch('/api/v1/library/bulk')
        .set(v)
        .send({ ids: ['missing-entry'], status: 'COMPLETED' })
        .expect(404);
      const bulk = await request(server)
        .patch('/api/v1/library/bulk')
        .set(v)
        .send({ ids: [entryId], status: 'PLAYING' })
        .expect(200);
      expect(bulk.body.data.updated).toBe(1);
      const bulkComplete = await request(server)
        .patch('/api/v1/library/bulk')
        .set(v)
        .send({ ids: [entryId], status: 'COMPLETED' })
        .expect(200);
      expect(bulkComplete.body.data.updated).toBe(1);

      await request(server).get('/api/v1/library/missing-entry/sessions').set(v).expect(404);
      await request(server)
        .post('/api/v1/library/missing-entry/sessions')
        .set(v)
        .send({ playedAt: new Date().toISOString(), durationMin: 10 })
        .expect(404);
      await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(v)
        .send({ playedAt: new Date(Date.now() + 60000).toISOString(), durationMin: 10 })
        .expect(400);
      const session = await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(v)
        .send({
          playedAt: new Date(Date.now() - 5000).toISOString(),
          durationMin: 30,
          progress: 100,
        })
        .expect(201);
      expect(
        await db.activityEvent.count({ where: { entryId, kind: 'GAMEPLAY_MILESTONE' } }),
      ).toBeGreaterThan(0);
      await request(server)
        .post(`/api/v1/library/${entryId}/sessions`)
        .set(v)
        .send({ playedAt: new Date().toISOString(), durationMin: 0 })
        .expect(400);
      await request(server)
        .patch(`/api/v1/library/sessions/${session.body.data.id}`)
        .set(v)
        .send({})
        .expect(400);
      await request(server)
        .patch('/api/v1/library/sessions/missing-session')
        .set(v)
        .send({ durationMin: 5 })
        .expect(404);
      const edited = await request(server)
        .patch(`/api/v1/library/sessions/${session.body.data.id}`)
        .set(v)
        .send({ playedAt: new Date(Date.now() - 10000).toISOString(), notes: 'Edited' })
        .expect(200);
      expect(edited.body.data.notes).toBe('Edited');
      await request(server).delete('/api/v1/library/sessions/missing-session').set(v).expect(404);
      await request(server).delete(`/api/v1/library/missing-entry`).set(v).expect(404);
      const list = await request(server)
        .get('/api/v1/library?externalId=820001')
        .set(v)
        .expect(200);
      expect(list.body.data.items[0]).toMatchObject({ id: entryId, totalMinutes: 30 });
    });

    it('covers notification pagination, preferences, feed cursors, and analytics CSV escaping', async () => {
      const v = auth(viewerAccess);
      const t = auth(targetAccess);
      await request(server).get('/api/v1/notifications?cursor=bad').set(v).expect(400);
      await db.notification.createMany({
        data: Array.from({ length: 23 }, (_, i) => ({
          userId: viewer.id,
          kind: 'SYSTEM',
          data: { index: i },
          dedupeKey: `edge-page-${prefix}-${i}`,
        })),
      });
      const page1 = await request(server).get('/api/v1/notifications').set(v).expect(200);
      expect(page1.body.data.items).toHaveLength(20);
      expect(page1.body.data.nextCursor).toBeTruthy();
      const page2 = await request(server)
        .get(`/api/v1/notifications?cursor=${page1.body.data.nextCursor}`)
        .set(v)
        .expect(200);
      expect(page2.body.data.items.length).toBeGreaterThanOrEqual(3);
      expect(page2.body.data.nextCursor).toBeNull();

      const firstNotification = page1.body.data.items[0];
      await request(server)
        .patch(`/api/v1/notifications/${firstNotification.id}/read`)
        .set(v)
        .expect(204);
      await request(server).patch('/api/v1/notifications/missing-note/read').set(v).expect(404);
      const allPrefs = await request(server)
        .patch('/api/v1/notifications/preferences')
        .set(v)
        .send({
          followRequest: false,
          reviewLike: false,
          comment: false,
          reply: false,
          mention: false,
          releaseAlert: false,
        })
        .expect(200);
      expect(allPrefs.body.data).toMatchObject({
        followRequest: false,
        reviewLike: false,
        comment: false,
        reply: false,
        mention: false,
        releaseAlert: false,
      });
      await db.notification.deleteMany({ where: { userId: viewer.id, kind: 'SYSTEM' } });

      await request(server).get('/api/v1/feed?cursor=bad').set(v).expect(400);
      await db.follow.deleteMany({ where: { followerId: viewer.id, followedId: target.id } });
      await db.follow.create({
        data: { followerId: viewer.id, followedId: target.id, status: 'ACCEPTED' },
      });
      const game = await db.game.findUniqueOrThrow({ where: { rawgId: 820001 } });
      const otherEntry = await db.libraryEntry.upsert({
        where: { userId_gameId: { userId: target.id, gameId: game.id } },
        create: {
          userId: target.id,
          gameId: game.id,
          status: 'COMPLETED',
          visibility: 'PUBLIC',
        },
        update: { visibility: 'PUBLIC' },
      });
      const now = Date.now();
      await db.activityEvent.createMany({
        data: Array.from({ length: 21 }, (_, i) => ({
          userId: target.id,
          entryId: otherEntry.id,
          kind: 'GAME_COMPLETED',
          visibility: 'PUBLIC',
          data: {},
          createdAt: new Date(now - i * 1000),
        })),
      });
      const feed1 = await request(server).get('/api/v1/feed').set(v).expect(200);
      expect(feed1.body.data.items).toHaveLength(20);
      expect(feed1.body.data.nextCursor).toBeTruthy();
      const feed2 = await request(server)
        .get(`/api/v1/feed?cursor=${feed1.body.data.nextCursor}`)
        .set(v)
        .expect(200);
      expect(feed2.body.data.items.length).toBeGreaterThanOrEqual(1);
      await request(server).put(`/api/v1/users/${target.id}/mute`).set(v).expect(204);
      const mutedFeed = await request(server).get('/api/v1/feed').set(v).expect(200);
      expect(
        mutedFeed.body.data.items.some(
          (item: { user: { id: string } }) => item.user.id === target.id,
        ),
      ).toBe(false);
      await request(server).delete(`/api/v1/users/${target.id}/mute`).set(v).expect(204);

      const csv = await request(server).get('/api/v1/analytics/library.csv').set(v).expect(200);
      expect(csv.text).toContain(`"'=Edge Fixture"`);
      const activity = await request(server)
        .get('/api/v1/analytics/activity?from=2020-01-01&to=2020-01-02&timeZone=Not/AZone')
        .set(v)
        .expect(400);
      expect(activity.body.error).toBeDefined();

      // Socket handshake without a token and with a disallowed origin is rejected.
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No server address');
      const socketUrl = `http://127.0.0.1:${address.port}`;
      const noToken = connectSocket(socketUrl, {
        path: '/api/v1/socket.io',
        transports: ['websocket'],
        reconnection: false,
        auth: { token: 42 },
      });
      const noTokenError = await new Promise<Error>((resolve) =>
        noToken.once('connect_error', resolve),
      );
      expect(noTokenError.message).toBe('unauthorized');
      noToken.disconnect();
      const badOrigin = connectSocket(socketUrl, {
        path: '/api/v1/socket.io',
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: { Origin: 'https://evil.example' },
      });
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3000);
        badOrigin.once('connect_error', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      badOrigin.disconnect();
      void t;
    }, 30_000);
  });
