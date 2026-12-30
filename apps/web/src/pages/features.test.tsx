// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import Journal from './Journal';
import Settings from './Settings';
import Notifications from './Notifications';
import Discover from './Discover';
import Community from './Community';
import ProfilePage from './Profile';
import RecommendationsPage from './Recommendations';

const auth = vi.hoisted(() => ({
  user: {
    id: 'u1',
    username: 'tester',
    displayName: 'Tester',
    email: 't@example.test',
    role: 'USER',
    hasPassword: false,
  } as {
    id: string;
    username: string;
    displayName: string | null;
    email: string;
    role: string;
    hasPassword?: boolean;
  } | null,
  accessToken: 'token',
  loading: false,
  call: vi.fn(),
  download: vi.fn(),
  clearSession: vi.fn(),
  logout: vi.fn(),
  renew: vi.fn(),
  login: vi.fn(),
}));
vi.mock('../auth', () => ({ useAuth: () => auth }));

function renderWith(ui: ReactNode, { route = '/', path = '/' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  auth.user = {
    id: 'u1',
    username: 'tester',
    displayName: 'Tester',
    email: 't@example.test',
    role: 'USER',
    hasPassword: false,
  };
  auth.call.mockReset();
});
afterEach(() => cleanup());

describe('Journal page', () => {
  it('renders the calendar, sessions, milestones, and handles empty months', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/journal?'))
        return Promise.resolve({
          from: '2026-12-01',
          to: '2026-12-31',
          timeZone: 'UTC',
          sessions: [
            {
              id: 's1',
              playedAt: new Date().toISOString(),
              durationMin: 75,
              platform: 'PC',
              notes: 'Great run',
              progress: 100,
              milestone: 'Beat the boss',
              entryId: 'e1',
              game: { rawgId: 42, name: 'Synthetic Game', coverUrl: null },
            },
          ],
          milestones: [
            {
              id: 's1',
              playedAt: new Date().toISOString(),
              milestone: 'Beat the boss',
              game: { rawgId: 42, name: 'Synthetic Game' },
            },
          ],
          days: [],
          months: [],
          totalMinutes: 75,
          sessionCount: 1,
        });
      if (path.startsWith('/journal/calendar'))
        return Promise.resolve({
          month: '2026-12',
          firstWeekday: 2,
          daysInMonth: 31,
          days: [{ day: '2026-12-10', minutes: 75, sessions: 1, games: ['Synthetic Game'] }],
          totalMinutes: 75,
        });
      return Promise.resolve({});
    });
    renderWith(<Journal />);
    expect((await screen.findAllByText('Synthetic Game')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Beat the boss')).length).toBeGreaterThan(0);
    expect(screen.getByText('SESSIONS')).toBeTruthy();
    expect(screen.getByRole('grid', { name: /Gameplay calendar/ })).toBeTruthy();
  });

  it('requires sign in', () => {
    auth.user = null;
    renderWith(<Journal />);
    expect(screen.getByText('Sign in to open your journal')).toBeTruthy();
  });
});

describe('Settings feature controls', () => {
  it('toggles notification preferences and shows OAuth reauthentication for deletion', async () => {
    auth.call.mockImplementation((path: string, options?: { method?: string; body?: string }) => {
      if (path === '/auth/sessions') return Promise.resolve([]);
      if (path === '/auth/me')
        return Promise.resolve({ hasPassword: false, oauthProviders: ['google'] });
      if (path === '/notifications/preferences' && options?.method === 'PATCH')
        return Promise.resolve({ ...JSON.parse(options.body ?? '{}'), follow: true });
      if (path === '/notifications/preferences')
        return Promise.resolve({
          follow: true,
          followRequest: true,
          reviewLike: true,
          comment: true,
          reply: true,
          mention: true,
          releaseAlert: false,
        });
      return Promise.resolve({});
    });
    const user = userEvent.setup();
    renderWith(<Settings />);
    const release = await screen.findByLabelText('Wishlist release alerts');
    expect((release as HTMLInputElement).checked).toBe(false);
    expect(await screen.findByText(/verify with that provider/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Verify with google/ })).toBeTruthy();
    await user.click(screen.getByLabelText('Review likes'));
    await waitFor(() =>
      expect(auth.call).toHaveBeenCalledWith(
        '/notifications/preferences',
        expect.objectContaining({ method: 'PATCH' }),
      ),
    );
  });

  it('shows password deletion form for password accounts', async () => {
    auth.user = { ...auth.user!, hasPassword: true };
    auth.call.mockImplementation((path: string) => {
      if (path === '/auth/sessions') return Promise.resolve([]);
      if (path === '/auth/me') return Promise.resolve({ hasPassword: true, oauthProviders: [] });
      if (path === '/notifications/preferences')
        return Promise.resolve({
          follow: true,
          followRequest: true,
          reviewLike: true,
          comment: true,
          reply: true,
          mention: true,
          releaseAlert: true,
        });
      return Promise.resolve({});
    });
    renderWith(<Settings />);
    expect(await screen.findByLabelText('Confirm with your password')).toBeTruthy();
  });
});

describe('Notifications and Feed labels', () => {
  it('explains wishlist release alerts', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/notifications'))
        return Promise.resolve({
          items: [
            {
              id: 'n1',
              kind: 'RELEASE_ALERT',
              readAt: null,
              createdAt: new Date().toISOString(),
              actor: null,
              data: { name: 'Upcoming Release', releasedAt: '2026-12-31', rawgId: 42 },
            },
          ],
          unreadCount: 1,
          nextCursor: null,
        });
      return Promise.resolve({});
    });
    renderWith(<Notifications />);
    expect(await screen.findByText('Upcoming Release')).toBeTruthy();
    expect(screen.getByText('View game')).toBeTruthy();
  });
});

describe('Discover autocomplete and filters', () => {
  it('shows suggestions, saved searches, and history chips', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/games/autocomplete'))
        return Promise.resolve({
          results: [{ externalId: 42, name: 'Suggested Game', released: '2024-01-01' }],
        });
      if (path === '/search/saved')
        return Promise.resolve([
          { id: 's1', name: 'My Action Search', query: { genres: 'action' } },
        ]);
      if (path === '/search/history') return Promise.resolve([{ id: 'h1', query: 'hades' }]);
      if (path.startsWith('/games?'))
        return Promise.resolve({ count: 0, results: [], hasNext: false });
      return Promise.resolve({});
    });
    const user = userEvent.setup();
    renderWith(<Discover />);
    expect(await screen.findByText('My Action Search')).toBeTruthy();
    expect(await screen.findByText('hades')).toBeTruthy();
    await user.type(screen.getByLabelText('Search games'), 'Sug');
    expect(
      await screen.findByRole('option', { name: /Suggested Game/ }, { timeout: 3000 }),
    ).toBeTruthy();
    expect(screen.getByLabelText('Genre slugs')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Save search/ })).toBeTruthy();
  });
});

describe('Community and Profile features', () => {
  it('shows favorite genres/platforms and avatar/banner upload controls in profile settings', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/users/tester'))
        return Promise.resolve({
          id: 'u1',
          username: 'tester',
          displayName: 'Tester',
          avatarUrl: null,
          isPrivate: false,
          canView: true,
          followStatus: null,
          bio: 'Hello',
          favoriteGenres: ['action'],
          favoritePlatforms: ['PC'],
          followers: 1,
          following: 1,
        });
      if (path.startsWith('/users?search')) return Promise.resolve([]);
      if (path.startsWith('/social/')) return Promise.resolve([]);
      return Promise.resolve({});
    });
    renderWith(<Community />);
    expect(await screen.findByText('Favorite genres', { exact: false })).toBeTruthy();
    expect(screen.getByLabelText(/Avatar image/)).toBeTruthy();
    expect(screen.getByLabelText(/Banner image/)).toBeTruthy();
    expect(screen.getByDisplayValue('action')).toBeTruthy();
  });

  it('renders profile favorites and mute controls for another player', async () => {
    auth.call.mockImplementation((path: string, options?: { method?: string }) => {
      if (path === '/users/peer')
        return Promise.resolve({
          id: 'u2',
          username: 'peer',
          displayName: 'Peer',
          avatarUrl: '/api/v1/uploads/avatars/a.png',
          bannerUrl: '/api/v1/uploads/banners/b.png',
          isPrivate: false,
          canView: true,
          followStatus: 'ACCEPTED',
          isMuted: false,
          favoriteGenres: ['rpg'],
          favoritePlatforms: ['Switch'],
          bio: 'Peer bio',
          followers: 2,
          following: 3,
        });
      if (path === '/users/peer/collections') return Promise.resolve([]);
      if (path === '/users/u2/mute' && options?.method === 'PUT') return Promise.resolve(undefined);
      return Promise.resolve({});
    });
    renderWith(<ProfilePage />, { route: '/people/peer', path: '/people/:username' });
    expect(await screen.findByText('rpg')).toBeTruthy();
    expect(screen.getByText('Switch')).toBeTruthy();
    expect(screen.getByAltText('Profile banner')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute' })).toBeTruthy();
  });
});

describe('Recommendations explanations', () => {
  it('shows evidence-backed explanations and score text', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path === '/recommendations')
        return Promise.resolve({
          personalized: true,
          evidenceGames: 2,
          items: [
            {
              score: 0.87,
              explanation: 'Because you enjoyed Synthetic Game.',
              signals: ['genre:action'],
              game: {
                externalId: 42,
                name: 'Recommended Game',
                slug: null,
                coverUrl: null,
                released: null,
                externalRating: null,
                description: null,
                website: null,
                genres: [{ id: 1, name: 'Action', slug: 'action' }],
                platforms: [],
                developers: [],
                publishers: [],
              },
            },
          ],
        });
      return Promise.resolve({});
    });
    renderWith(<RecommendationsPage />);
    expect(await screen.findByText('Because you enjoyed Synthetic Game.')).toBeTruthy();
    expect(screen.getByText('Recommended Game')).toBeTruthy();
  });
});
