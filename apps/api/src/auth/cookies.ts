import type { CookieOptions } from 'express';
import { config } from '../config';

export const refreshCookieName = 'gamelog_refresh';
export const oauthStateCookieName = 'gamelog_oauth_state';
export const reauthCookieName = 'gamelog_reauth';

export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
};

export const oauthStateCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth/oauth',
  maxAge: 10 * 60 * 1000,
};

export const reauthCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
  maxAge: 10 * 60 * 1000,
};
