import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { Gamepad2, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from './auth';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import type { NotificationPage } from './types';

const Discover = lazy(() => import('./pages/Discover'));
const GameDetail = lazy(() => import('./pages/GameDetail'));
const Library = lazy(() => import('./pages/Library'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Community = lazy(() => import('./pages/Community'));
const ProfilePage = lazy(() => import('./pages/Profile'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Feed = lazy(() => import('./pages/Feed'));
const Journal = lazy(() => import('./pages/Journal'));
const Admin = lazy(() => import('./pages/Admin'));
const Settings = lazy(() => import('./pages/Settings'));
const CollectionsList = lazy(() =>
  import('./pages/Collections').then((m) => ({ default: m.CollectionsList })),
);
const CollectionDetailPage = lazy(() =>
  import('./pages/Collections').then((m) => ({ default: m.CollectionDetailPage })),
);

function RealtimeBridge() {
  const { accessToken, renew, clearSession } = useAuth();
  const client = useQueryClient();
  useEffect(() => {
    if (!accessToken) return;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      path: '/api/v1/socket.io',
      transports: ['websocket'],
      auth: { token: accessToken },
    });
    let expired = false;
    const sync = () => {
      void client.invalidateQueries({ queryKey: ['notifications'] });
    };
    socket.on('connect', sync);
    socket.on('notifications:changed', sync);
    socket.on('auth:expired', () => {
      expired = true;
      void renew().catch(() => {});
    });
    socket.on('auth:revoked', clearSession);
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect' && !expired) clearSession();
    });
    socket.on('connect_error', (error) => {
      if (error.message === 'unauthorized') void renew().catch(() => {});
    });
    return () => {
      socket.disconnect();
    };
  }, [accessToken, client, renew, clearSession]);
  return null;
}

function Header() {
  const { user, loading, logout, call } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() =>
    localStorage.getItem('gamelog-theme') === 'light' ? 'light' : 'dark',
  );
  const [error, setError] = useState('');
  const inbox = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: ({ signal }) =>
      call<NotificationPage>('/notifications', { authenticated: true, signal }),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('gamelog-theme', theme);
  }, [theme]);
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="GameLog home">
          <span className="brand-mark">
            <Gamepad2 size={20} strokeWidth={2.3} />
          </span>
          <span>
            game<span>log</span>
            <i>.</i>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/" end>
            Discover
          </NavLink>
          <NavLink to="/library">My library</NavLink>
          {user && <NavLink to="/collections">Collections</NavLink>}
          {user && <NavLink to="/feed">Activity</NavLink>}
          {user && <NavLink to="/journal">Journal</NavLink>}
          <NavLink to="/people">People</NavLink>
          {user && (
            <NavLink to="/notifications">
              Inbox
              {Boolean(inbox.data?.unreadCount) && (
                <span
                  className="unread-badge"
                  aria-label={`${inbox.data!.unreadCount} unread notifications`}
                >
                  {inbox.data!.unreadCount > 99 ? '99+' : inbox.data!.unreadCount}
                </span>
              )}
            </NavLink>
          )}
          {(user?.role === 'ADMIN' || user?.role === 'MODERATOR') && (
            <NavLink to="/admin">Admin</NavLink>
          )}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button theme-button"
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          {!loading &&
            (user ? (
              <>
                <Link className="header-user" to={`/people/${user.username}`}>
                  @{user.username}
                </Link>
                <button
                  className="icon-button"
                  type="button"
                  title="Sign out"
                  aria-label="Sign out"
                  onClick={() => {
                    setError('');
                    void logout()
                      .then(() => navigate('/'))
                      .catch(() => setError('Could not sign out. Please try again.'));
                  }}
                >
                  <LogOut size={19} />
                </button>
              </>
            ) : (
              <>
                <Link className="text-link sign-in" to="/login">
                  Sign in
                </Link>
                <Link className="button button-small" to="/register">
                  Join GameLog
                </Link>
              </>
            ))}
        </div>
        {error && (
          <span className="header-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </header>
  );
}

export function App() {
  return (
    <div className="app-shell">
      <RealtimeBridge />
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <Header />
      <main id="main-content" className="main-content">
        <Suspense
          fallback={
            <div className="page-wrap loading-page" role="status">
              Loading GameLog…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Discover />} />
            <Route path="/games/:id" element={<GameDetail />} />
            <Route path="/library" element={<Library />} />
            <Route path="/people" element={<Community />} />
            <Route path="/people/:username" element={<ProfilePage />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/feed" element={<Feed />} />
            <Route path="/journal" element={<Journal />} />
            <Route path="/collections" element={<CollectionsList />} />
            <Route path="/collections/:id" element={<CollectionDetailPage />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
            <Route path="/reset-password" element={<AuthPage mode="reset" />} />
            <Route path="/verify-email" element={<AuthPage mode="verify" />} />
            <Route
              path="*"
              element={
                <div className="page-wrap empty-state">
                  <h1>Page not found</h1>
                  <p>That page is not on the map.</p>
                  <Link className="button" to="/">
                    Go to discover
                  </Link>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <span className="footer-brand">
            gamelog<span>.</span>
          </span>
          <p>A little more meaning for every game you play.</p>
          <a href="https://rawg.io/" target="_blank" rel="noreferrer">
            Game data provided by RAWG
          </a>
        </div>
      </footer>
    </div>
  );
}
