// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import Library from './Library';
import Reviews from './Reviews';
import Discover from './Discover';
import Analytics from './Analytics';
import Admin from './Admin';
import Settings from './Settings';
import Notifications from './Notifications';
import GameDetail from './GameDetail';
import { CollectionsList } from './Collections';
import { ErrorNotice, GameSkeletons } from '../components';
import type { Game } from '../types';

const auth = vi.hoisted(() => ({
  user: {
    id: 'u1',
    username: 'tester',
    displayName: 'Tester',
    email: 't@example.test',
    role: 'USER',
  } as {
    id: string;
    username: string;
    displayName: string | null;
    email: string;
    role: string;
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

function renderWith(
  ui: ReactNode,
  { route = '/', path = '/' }: { route?: string; path?: string } = {},
) {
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

const game: Game = {
  externalId: 42,
  name: 'Synthetic Game',
  slug: 'synthetic',
  coverUrl: null,
  released: null,
  externalRating: null,
  description: null,
  website: null,
  genres: [{ id: 1, name: 'Adventure', slug: 'adventure' }],
  platforms: [],
  developers: [],
  publishers: [],
  tags: [],
  screenshots: [],
  stores: [],
};

function defaultUser() {
  auth.user = {
    id: 'u1',
    username: 'tester',
    displayName: 'Tester',
    email: 't@example.test',
    role: 'USER',
  };
}

afterEach(() => cleanup());

beforeEach(() => {
  defaultUser();
  auth.call.mockReset();
  auth.download.mockReset();
  auth.logout.mockReset();
});

describe('shared components', () => {
  it('announces errors and loading skeletons accessibly', async () => {
    const retry = vi.fn();
    render(<ErrorNotice message="Something broke" retry={retry} />);
    expect(screen.getByRole('alert').textContent).toContain('Something broke');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    render(<GameSkeletons />);
    expect(screen.getByRole('status', { name: 'Loading games' })).toBeTruthy();
  });
});

describe('Library page', () => {
  const entry = {
    id: 'e1',
    status: 'PLAYING' as const,
    version: 1,
    totalMinutes: 30,
    ratingHalf: null,
    favorite: false,
    visibility: 'PRIVATE' as const,
    platform: null,
    notes: null,
    startedAt: null,
    completedAt: null,
    replayCount: 0,
    game: { id: 'g1', rawgId: 42, name: 'Synthetic Game', coverUrl: null, releasedAt: null },
  };
  function mockLibrary() {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/library?'))
        return Promise.resolve({ items: [entry], total: 1, page: 1, hasNext: false });
      if (path === '/analytics/summary')
        return Promise.resolve({
          played: 1,
          completed: 0,
          completionPercentage: 0,
          totalMinutes: 30,
          averageRating: null,
          counts: { PLAYING: 1 },
        });
      if (path.startsWith('/library/')) return Promise.reject(new Error('Update failed'));
      return Promise.resolve({});
    });
  }

  it('rolls back an optimistic status update when the server rejects it', async () => {
    mockLibrary();
    const user = userEvent.setup();
    renderWith(<Library />);
    expect(await screen.findByText('Synthetic Game')).toBeTruthy();
    const select = screen.getByLabelText('Status for Synthetic Game');
    await user.selectOptions(select, 'COMPLETED');
    await waitFor(() => expect((select as HTMLSelectElement).value).toBe('PLAYING'));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('shows bulk selection controls', async () => {
    mockLibrary();
    const user = userEvent.setup();
    renderWith(<Library />);
    await screen.findByText('Synthetic Game');
    await user.click(screen.getByLabelText('Select Synthetic Game'));
    expect(screen.getByText('1 selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update selected' })).toBeTruthy();
  });
});

describe('Discover page', () => {
  it('debounces search into the API query and handles errors', async () => {
    const calls: string[] = [];
    auth.call.mockImplementation((path: string) => {
      calls.push(path);
      if (path.includes('search=Portal'))
        return Promise.resolve({ count: 1, results: [game], hasNext: false });
      if (path.includes('search=Fail')) return Promise.reject(new Error('Catalogue offline'));
      return Promise.resolve({ count: 0, results: [], hasNext: false });
    });
    const user = userEvent.setup();
    renderWith(<Discover />);
    await user.type(screen.getByLabelText('Search games'), 'Portal');
    await waitFor(() => expect(calls.some((path) => path.includes('search=Portal'))).toBe(true), {
      timeout: 3000,
    });
    expect(await screen.findByText('Synthetic Game')).toBeTruthy();

    await user.clear(screen.getByLabelText('Search games'));
    await user.type(screen.getByLabelText('Search games'), 'Fail');
    expect(await screen.findByText('Catalogue offline', {}, { timeout: 3000 })).toBeTruthy();
  });
});

describe('Reviews page', () => {
  it('reveals spoilers and submits a review', async () => {
    const review = {
      id: 'r1',
      userId: 'u2',
      ratingHalf: 9,
      body: 'Hidden spoiler body',
      spoiler: true,
      createdAt: new Date().toISOString(),
      user: { id: 'u2', username: 'peer', displayName: 'Peer' },
      _count: { likes: 0, comments: 0 },
      likedByMe: false,
    };
    auth.call.mockImplementation((path: string, options?: { method?: string }) => {
      if (path.startsWith('/reviews?'))
        return Promise.resolve({
          items: [review],
          average: 4.5,
          count: 1,
          distribution: { 9: 1 },
          page: 1,
          hasNext: false,
        });
      if (path === '/reviews' && options?.method === 'PUT') return Promise.resolve(review);
      return Promise.resolve({});
    });
    const user = userEvent.setup();
    renderWith(<Reviews externalId={42} />);
    expect(await screen.findByRole('button', { name: 'Reveal spoiler' })).toBeTruthy();
    expect(screen.queryByText('Hidden spoiler body')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reveal spoiler' }));
    expect(screen.getByText('Hidden spoiler body')).toBeTruthy();
    await user.type(screen.getByLabelText('Your review'), 'My new review');
    await user.click(screen.getByRole('button', { name: 'Publish review' }));
    await waitFor(() =>
      expect(auth.call).toHaveBeenCalledWith(
        '/reviews',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
  });
});

describe('Analytics page', () => {
  it('renders summary metrics and triggers CSV export', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path === '/analytics/summary')
        return Promise.resolve({
          played: 2,
          completed: 1,
          dropped: 0,
          backlog: 1,
          completionPercentage: 50,
          totalMinutes: 90,
          averageRating: 4.5,
          counts: { COMPLETED: 1, WISHLIST: 1 },
          favoriteGenres: [{ name: 'Adventure', count: 1 }],
          topPlatforms: [{ platform: 'PC', minutes: 90 }],
          mostPlayedGames: [{ name: 'Synthetic Game', rawgId: 42, minutes: 90 }],
          reviewActivity: { reviews: 1, likesReceived: 2, commentsReceived: 1 },
        });
      if (path.startsWith('/analytics/activity'))
        return Promise.resolve({
          from: '2026-01-01',
          to: '2026-12-31',
          timeZone: 'UTC',
          daily: [],
          monthly: [],
          totalMinutes: 90,
          sessions: 2,
          longestStreak: 1,
          ratingDistribution: [{ ratingHalf: 9, count: 1 }],
        });
      return Promise.resolve({});
    });
    const user = userEvent.setup();
    renderWith(<Analytics />);
    expect(await screen.findByText('50%')).toBeTruthy();
    expect(screen.getByText('Adventure')).toBeTruthy();
    expect(screen.getByText('PC')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() =>
      expect(auth.download).toHaveBeenCalledWith('/analytics/library.csv', 'gamelog-library.csv'),
    );
  });

  it('shows a sign-in gate when signed out', () => {
    auth.user = null;
    renderWith(<Analytics />);
    expect(screen.getByText('Sign in to see your insights')).toBeTruthy();
  });
});

describe('Admin and Settings pages', () => {
  it('blocks standard users from the admin console', () => {
    renderWith(<Admin />);
    expect(screen.getByText('Restricted area')).toBeTruthy();
  });

  it('renders the admin overview for administrators', async () => {
    auth.user = {
      id: 'a1',
      username: 'admin',
      displayName: 'Admin',
      email: 'a@example.test',
      role: 'ADMIN',
    };
    auth.call.mockImplementation((path: string) => {
      if (path === '/admin/overview') return Promise.resolve({ users: 5, games: 7, reviews: 3 });
      if (path.startsWith('/admin/reports')) return Promise.resolve([]);
      return Promise.resolve([]);
    });
    renderWith(<Admin />);
    expect(await screen.findByRole('heading', { name: /Admin console/ })).toBeTruthy();
    expect(await screen.findByText('TOTAL USERS')).toBeTruthy();
  });

  it('lists active sessions and the delete account form in settings', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path === '/auth/sessions')
        return Promise.resolve([
          {
            id: 's1',
            userAgent: 'Test Browser',
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            isCurrent: true,
          },
        ]);
      return Promise.resolve({});
    });
    renderWith(<Settings />);
    expect(await screen.findByText('Test Browser')).toBeTruthy();
    expect(screen.getByText('Delete account')).toBeTruthy();
    expect(screen.getByLabelText('Confirm with your password')).toBeTruthy();
  });
});

describe('Notifications and Collections pages', () => {
  it('renders notification descriptions including mentions', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path.startsWith('/notifications'))
        return Promise.resolve({
          items: [
            {
              id: 'n1',
              kind: 'MENTION',
              readAt: null,
              createdAt: new Date().toISOString(),
              actor: { id: 'u2', username: 'peer', displayName: 'Peer' },
            },
            {
              id: 'n2',
              kind: 'FOLLOW',
              readAt: null,
              createdAt: new Date().toISOString(),
              actor: { id: 'u3', username: 'other', displayName: null },
            },
          ],
          unreadCount: 2,
          nextCursor: null,
        });
      return Promise.resolve({});
    });
    renderWith(<Notifications />);
    expect(await screen.findByText('mentioned you.')).toBeTruthy();
    expect(screen.getByText('started following you.')).toBeTruthy();
  });

  it('gates collections behind sign-in', () => {
    auth.user = null;
    renderWith(<CollectionsList />);
    expect(screen.getByText('Sign in to curate collections')).toBeTruthy();
  });
});

describe('GameDetail page', () => {
  it('handles missing metadata gracefully', async () => {
    auth.call.mockImplementation((path: string) => {
      if (path === '/games/42') return Promise.resolve(game);
      if (path === '/games/42/similar') return Promise.resolve({ results: [] });
      if (path.startsWith('/library?'))
        return Promise.resolve({ items: [], total: 0, page: 1, hasNext: false });
      if (path === '/collections') return Promise.resolve([]);
      if (path.startsWith('/reviews?'))
        return Promise.resolve({
          items: [],
          average: null,
          count: 0,
          distribution: {},
          page: 1,
          hasNext: false,
        });
      return Promise.resolve({});
    });
    renderWith(<GameDetail />, { route: '/games/42', path: '/games/:id' });
    expect(await screen.findByRole('heading', { name: /Synthetic Game/ })).toBeTruthy();
    expect(screen.getByText('Release date TBA')).toBeTruthy();
    expect(screen.getByText('A description is not available for this game yet.')).toBeTruthy();
    expect(screen.getAllByText('Not available').length).toBeGreaterThan(0);
    expect(screen.queryByText('Similar games')).toBeNull();
  });
});
