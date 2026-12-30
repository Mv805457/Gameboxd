import { config } from '../config';
import { AppError } from '../errors';

export type OAuthProviderName = 'google' | 'github';
export type OAuthMode = 'login' | 'link' | 'reauth';

export type OAuthProfile = {
  provider: OAuthProviderName;
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

export interface OAuthClient {
  configured(provider: OAuthProviderName): boolean;
  buildAuthorizeUrl(provider: OAuthProviderName, state: string, redirectUri: string): string;
  exchange(provider: OAuthProviderName, code: string, redirectUri: string): Promise<OAuthProfile>;
}

export type OAuthEnv = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_BASE_URL: string;
  GOOGLE_TOKEN_URL: string;
  GOOGLE_API_BASE_URL: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_OAUTH_BASE_URL: string;
  GITHUB_API_BASE_URL: string;
};

export function createOAuthClient(env: OAuthEnv = config): OAuthClient {
  const credentials = (provider: OAuthProviderName) =>
    provider === 'google'
      ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }
      : { id: env.GITHUB_CLIENT_ID, secret: env.GITHUB_CLIENT_SECRET };

  return {
    configured(provider) {
      const { id, secret } = credentials(provider);
      return Boolean(id && secret);
    },
    buildAuthorizeUrl(provider, state, redirectUri) {
      const { id } = credentials(provider);
      if (!id)
        throw new AppError(503, 'OAUTH_NOT_CONFIGURED', 'This sign-in provider is not configured.');
      if (provider === 'google') {
        const url = new URL('/o/oauth2/v2/auth', env.GOOGLE_OAUTH_BASE_URL);
        url.searchParams.set('client_id', id);
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', 'openid email profile');
        url.searchParams.set('state', state);
        url.searchParams.set('prompt', 'select_account');
        return url.toString();
      }
      const url = new URL('/login/oauth/authorize', env.GITHUB_OAUTH_BASE_URL);
      url.searchParams.set('client_id', id);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('scope', 'read:user user:email');
      url.searchParams.set('state', state);
      return url.toString();
    },
    async exchange(provider, code, redirectUri) {
      const { id, secret } = credentials(provider);
      if (!id || !secret)
        throw new AppError(503, 'OAUTH_NOT_CONFIGURED', 'This sign-in provider is not configured.');
      if (provider === 'google') {
        const tokenResponse = await fetch(env.GOOGLE_TOKEN_URL, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: new URLSearchParams({
            code,
            client_id: id,
            client_secret: secret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        });
        if (!tokenResponse.ok)
          throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Could not sign in with Google.');
        const token = (await tokenResponse.json()) as { access_token?: string };
        if (!token.access_token)
          throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Could not sign in with Google.');
        const profileResponse = await fetch(`${env.GOOGLE_API_BASE_URL}/oauth2/v3/userinfo`, {
          signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${token.access_token}`, Accept: 'application/json' },
        });
        if (!profileResponse.ok)
          throw new AppError(401, 'OAUTH_PROFILE_FAILED', 'Could not read your Google profile.');
        const profile = (await profileResponse.json()) as {
          sub?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
          picture?: string;
        };
        if (!profile.sub)
          throw new AppError(401, 'OAUTH_PROFILE_FAILED', 'Could not read your Google profile.');
        return {
          provider: 'google',
          providerAccountId: profile.sub,
          email: profile.email?.toLowerCase() ?? null,
          emailVerified: profile.email_verified === true,
          username: null,
          displayName: profile.name ?? null,
          avatarUrl: profile.picture ?? null,
        };
      }
      const tokenResponse = await fetch(
        new URL('/login/oauth/access_token', env.GITHUB_OAUTH_BASE_URL),
        {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            client_id: id,
            client_secret: secret,
            code,
            redirect_uri: redirectUri,
          }),
        },
      );
      if (!tokenResponse.ok)
        throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Could not sign in with GitHub.');
      const token = (await tokenResponse.json()) as { access_token?: string };
      if (!token.access_token)
        throw new AppError(401, 'OAUTH_EXCHANGE_FAILED', 'Could not sign in with GitHub.');
      const headers = {
        Authorization: `Bearer ${token.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GameLog',
      };
      const profileResponse = await fetch(`${env.GITHUB_API_BASE_URL}/user`, {
        signal: AbortSignal.timeout(8000),
        headers,
      });
      if (!profileResponse.ok)
        throw new AppError(401, 'OAUTH_PROFILE_FAILED', 'Could not read your GitHub profile.');
      const profile = (await profileResponse.json()) as {
        id?: number;
        login?: string;
        name?: string;
        avatar_url?: string;
        email?: string | null;
      };
      if (!profile.id)
        throw new AppError(401, 'OAUTH_PROFILE_FAILED', 'Could not read your GitHub profile.');
      let email = profile.email?.toLowerCase() ?? null;
      let emailVerified = Boolean(email);
      if (!email) {
        const emailsResponse = await fetch(`${env.GITHUB_API_BASE_URL}/user/emails`, {
          signal: AbortSignal.timeout(8000),
          headers,
        });
        if (emailsResponse.ok) {
          const emails = (await emailsResponse.json()) as {
            email?: string;
            primary?: boolean;
            verified?: boolean;
          }[];
          const primary =
            emails.find((item) => item.primary && item.verified) ??
            emails.find((item) => item.verified);
          email = primary?.email?.toLowerCase() ?? null;
          emailVerified = Boolean(primary);
        }
      }
      return {
        provider: 'github',
        providerAccountId: String(profile.id),
        email,
        emailVerified,
        username: profile.login ?? null,
        displayName: profile.name ?? profile.login ?? null,
        avatarUrl: profile.avatar_url ?? null,
      };
    },
  };
}
