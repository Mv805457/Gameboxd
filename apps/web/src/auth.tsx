import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from './types';

type Session = { user: User; accessToken: string };
type RequestOptions = RequestInit & { authenticated?: boolean };
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

async function send<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD'].includes((options.method ?? 'GET').toUpperCase()))
    headers.set('X-GameLog-Request', '1');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`/api/v1${path}`, { ...options, headers, credentials: 'include' });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      payload?.error?.message ?? 'Could not complete your request.',
      response.status,
      payload?.error?.code ?? 'REQUEST_FAILED',
    );
  return payload.data as T;
}

let refreshInFlight: Promise<Session> | null = null;
function refreshSession() {
  refreshInFlight ??= send<Session>('/auth/refresh', { method: 'POST' }).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

type AuthContextValue = {
  user: User | null;
  accessToken: string | null;
  loading: boolean;
  call<T>(path: string, options?: RequestOptions): Promise<T>;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  renew(): Promise<void>;
  clearSession(): void;
  download(path: string, filename: string): Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionRef = useRef<Session | null>(null);
  const queryClient = useQueryClient();
  const update = useCallback((value: Session | null) => {
    sessionRef.current = value;
    setSession(value);
  }, []);
  useEffect(() => {
    let live = true;
    refreshSession()
      .then((value) => {
        if (live) update(value);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [update]);
  const call = useCallback(
    async <T,>(path: string, options: RequestOptions = {}) => {
      const { authenticated, ...requestOptions } = options;
      const token = authenticated ? sessionRef.current?.accessToken : undefined;
      if (authenticated && !token) throw new ApiError('Please sign in.', 401, 'UNAUTHENTICATED');
      try {
        return await send<T>(path, requestOptions, token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401 || !authenticated) throw error;
        try {
          const refreshed = await refreshSession();
          update(refreshed);
          return await send<T>(path, requestOptions, refreshed.accessToken);
        } catch (refreshError) {
          update(null);
          queryClient.clear();
          throw refreshError;
        }
      }
    },
    [queryClient, update],
  );
  const login = useCallback(
    async (email: string, password: string) => {
      update(
        await send<Session>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }),
      );
      queryClient.clear();
    },
    [queryClient, update],
  );
  const clearSession = useCallback(() => {
    update(null);
    queryClient.clear();
  }, [queryClient, update]);
  const renew = useCallback(async () => {
    try {
      update(await refreshSession());
    } catch (error) {
      clearSession();
      throw error;
    }
  }, [clearSession, update]);
  const logout = useCallback(async () => {
    await send('/auth/logout', { method: 'POST' });
    update(null);
    queryClient.clear();
  }, [queryClient, update]);
  const download = useCallback(
    async (path: string, filename: string) => {
      const token = sessionRef.current?.accessToken;
      if (!token) throw new ApiError('Please sign in.', 401, 'UNAUTHENTICATED');
      const get = (access: string) =>
        fetch(`/api/v1${path}`, {
          credentials: 'include',
          headers: { Authorization: `Bearer ${access}` },
        });
      let response = await get(token);
      if (response.status === 401) {
        try {
          const refreshed = await refreshSession();
          update(refreshed);
          response = await get(refreshed.accessToken);
        } catch (error) {
          clearSession();
          throw error;
        }
      }
      if (!response.ok)
        throw new ApiError(
          'Could not export your data. Please try again.',
          response.status,
          'EXPORT_FAILED',
        );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [clearSession, update],
  );
  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      accessToken: session?.accessToken ?? null,
      loading,
      call,
      login,
      logout,
      renew,
      clearSession,
      download,
    }),
    [session, loading, call, login, logout, renew, clearSession, download],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
