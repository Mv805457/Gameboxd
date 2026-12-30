import { describe, expect, it, afterAll, beforeAll } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createOAuthClient } from './auth/oauth';
import { AppError } from './errors';

describe('OAuth provider client (upstream HTTP exchanged with a local mock)', () => {
  let server: Server;
  let base = '';
  const seen: string[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/google-token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: 'google-access' }));
        return;
      }
      if (url.pathname === '/oauth2/v3/userinfo') {
        if (req.headers.authorization !== 'Bearer google-access') {
          res.writeHead(401).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            sub: 'g-1',
            email: 'Mock@Example.test',
            email_verified: true,
            name: 'Mock Google',
            picture: 'https://example.test/avatar.png',
          }),
        );
        return;
      }
      if (url.pathname === '/login/oauth/access_token') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: 'github-access' }));
        return;
      }
      if (url.pathname === '/user') {
        if (req.headers.authorization !== 'Bearer github-access') {
          res.writeHead(401).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 77,
            login: 'mockdev',
            name: 'Mock Dev',
            email: null,
            avatar_url: null,
          }),
        );
        return;
      }
      if (url.pathname === '/user/emails') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([{ email: 'hidden@example.test', primary: false, verified: true }]));
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No mock server address');
    base = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const env = () => ({
    GOOGLE_CLIENT_ID: 'google-id',
    GOOGLE_CLIENT_SECRET: 'google-secret',
    GOOGLE_OAUTH_BASE_URL: base,
    GOOGLE_TOKEN_URL: `${base}/google-token`,
    GOOGLE_API_BASE_URL: base,
    GITHUB_CLIENT_ID: 'github-id',
    GITHUB_CLIENT_SECRET: 'github-secret',
    GITHUB_OAUTH_BASE_URL: base,
    GITHUB_API_BASE_URL: base,
  });

  it('builds Google and GitHub authorize URLs with state and scope', () => {
    const client = createOAuthClient(env());
    expect(client.configured('google')).toBe(true);
    expect(client.configured('github')).toBe(true);
    const google = new URL(client.buildAuthorizeUrl('google', 'state-1', 'http://localhost/cb'));
    expect(google.pathname).toBe('/o/oauth2/v2/auth');
    expect(google.searchParams.get('client_id')).toBe('google-id');
    expect(google.searchParams.get('state')).toBe('state-1');
    expect(google.searchParams.get('scope')).toContain('email');
    const github = new URL(client.buildAuthorizeUrl('github', 'state-2', 'http://localhost/cb'));
    expect(github.pathname).toBe('/login/oauth/authorize');
    expect(github.searchParams.get('scope')).toBe('read:user user:email');
  });

  it('reports unconfigured providers and refuses to exchange', async () => {
    const client = createOAuthClient({ ...env(), GOOGLE_CLIENT_ID: undefined });
    expect(client.configured('google')).toBe(false);
    expect(() => client.buildAuthorizeUrl('google', 's', 'http://localhost/cb')).toThrow(AppError);
    await expect(client.exchange('google', 'code', 'http://localhost/cb')).rejects.toMatchObject({
      status: 503,
    });
  });

  it('exchanges a Google code for a normalized verified profile', async () => {
    const client = createOAuthClient(env());
    const profile = await client.exchange('google', 'code', 'http://localhost/cb');
    expect(profile).toMatchObject({
      provider: 'google',
      providerAccountId: 'g-1',
      email: 'mock@example.test',
      emailVerified: true,
      displayName: 'Mock Google',
    });
    expect(seen).toContain('POST /google-token');
  });

  it('exchanges a GitHub code and falls back to the verified email list', async () => {
    const client = createOAuthClient(env());
    const profile = await client.exchange('github', 'code', 'http://localhost/cb');
    expect(profile).toMatchObject({
      provider: 'github',
      providerAccountId: '77',
      email: 'hidden@example.test',
      emailVerified: true,
      username: 'mockdev',
    });
  });

  it('rejects a token endpoint failure with a safe error', async () => {
    const client = createOAuthClient({ ...env(), GOOGLE_TOKEN_URL: `${base}/missing` });
    await expect(client.exchange('google', 'code', 'http://localhost/cb')).rejects.toMatchObject({
      code: 'OAUTH_EXCHANGE_FAILED',
    });
  });
});
