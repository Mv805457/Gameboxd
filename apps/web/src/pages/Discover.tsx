import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookmarkPlus, ListChecks, Save, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice, GameCard, GameSkeletons } from '../components';
import type { GamePage } from '../types';

const tabs = [
  { id: 'popular', label: 'Popular' },
  { id: 'rated', label: 'Top rated' },
  { id: 'recent', label: 'New releases' },
  { id: 'upcoming', label: 'Coming soon' },
];
const filterKeys = [
  'search',
  'view',
  'page',
  'ordering',
  'genres',
  'platforms',
  'dates',
  'minRating',
  'maxRating',
  'developers',
  'publishers',
  'tags',
] as const;
type Suggestions = {
  results: { externalId: number; name: string; released: string | null }[];
};
type SavedSearch = { id: string; name: string; query: Record<string, string | number> };
type HistoryItem = { id: string; query: string };

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function Discover() {
  const { call, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? params.get('search') ?? '';
  const active = tabs.some((tab) => tab.id === params.get('view'))
    ? params.get('view')!
    : 'popular';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [draft, setDraft] = useState(query);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [savedName, setSavedName] = useState('');
  const searchTimer = useRef<number | null>(null);

  const [filters, setFilters] = useState({
    genres: params.get('genres') ?? '',
    platforms: params.get('platforms') ?? '',
    dates: params.get('dates') ?? '',
    minRating: params.get('minRating') ?? '',
    maxRating: params.get('maxRating') ?? '',
    developers: params.get('developers') ?? '',
    publishers: params.get('publishers') ?? '',
    tags: params.get('tags') ?? '',
  });
  useEffect(() => {
    setDraft(query);
  }, [query]);
  useEffect(() => {
    if (draft === query) return;
    searchTimer.current = window.setTimeout(
      () =>
        setParams(
          (old) => {
            const next = new URLSearchParams(old);
            if (draft.trim()) next.set('q', draft.trim());
            else next.delete('q');
            next.delete('page');
            return next;
          },
          { replace: true },
        ),
      350,
    );
    return () => {
      if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    };
  }, [draft, query, setParams]);

  const suggestions = useQuery({
    queryKey: ['autocomplete', draft.trim()],
    queryFn: ({ signal }) =>
      call<Suggestions>(`/games/autocomplete?q=${encodeURIComponent(draft.trim())}`, { signal }),
    enabled: draft.trim().length >= 2 && showSuggestions,
  });
  const saved = useQuery({
    queryKey: ['saved-searches', user?.id],
    queryFn: ({ signal }) => call<SavedSearch[]>('/search/saved', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const history = useQuery({
    queryKey: ['search-history', user?.id],
    queryFn: ({ signal }) =>
      call<HistoryItem[]>('/search/history', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const recordHistory = useMutation({
    mutationFn: (value: string) =>
      call('/search/history', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ query: value }),
      }),
    onSuccess: () => void history.refetch(),
  });
  const saveSearch = useMutation({
    mutationFn: () =>
      call('/search/saved', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ name: savedName.trim(), query: currentQueryObject() }),
      }),
    onSuccess: () => {
      setSavedName('');
      void saved.refetch();
    },
  });
  const removeSaved = useMutation({
    mutationFn: (id: string) =>
      call(`/search/saved/${id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () => void saved.refetch(),
  });
  const clearHistory = useMutation({
    mutationFn: () => call('/search/history', { authenticated: true, method: 'DELETE' }),
    onSuccess: () => void history.refetch(),
  });

  function currentQueryObject() {
    const entries: Record<string, string | number> = {};
    for (const key of filterKeys) {
      if (key === 'search' || key === 'page') continue;
      const value = params.get(key);
      if (value) entries[key] = value;
    }
    if (query) entries.search = query;
    return entries;
  }

  const apiParams = new URLSearchParams({
    page: String(page),
    page_size: '20',
    ordering:
      params.get('ordering') ??
      (active === 'rated'
        ? '-rating'
        : active === 'recent'
          ? '-released'
          : active === 'upcoming'
            ? 'released'
            : '-added'),
  });
  if (query) apiParams.set('search', query);
  const now = new Date();
  if (active === 'recent' && !params.get('dates')) {
    const from = new Date(now);
    from.setUTCMonth(from.getUTCMonth() - 6);
    apiParams.set('dates', `${day(from)},${day(now)}`);
  }
  if (active === 'upcoming' && !params.get('dates')) {
    const until = new Date(now);
    until.setUTCMonth(until.getUTCMonth() + 6);
    apiParams.set('dates', `${day(now)},${day(until)}`);
  }
  for (const key of [
    'genres',
    'platforms',
    'dates',
    'minRating',
    'maxRating',
    'developers',
    'publishers',
    'tags',
  ]) {
    const value = params.get(key);
    if (value) apiParams.set(key, value);
  }
  const games = useQuery({
    queryKey: ['games', apiParams.toString()],
    queryFn: ({ signal }) => call<GamePage>(`/games?${apiParams}`, { signal }),
  });
  function setView(view: string) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set('view', view);
      next.delete('page');
      return next;
    });
  }
  function setPage(nextPage: number) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set('page', String(nextPage));
      return next;
    });
    document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth' });
  }
  function applyFilters() {
    setParams((old) => {
      const next = new URLSearchParams(old);
      for (const [key, value] of Object.entries(filters)) {
        if (value.trim()) next.set(key, value.trim());
        else next.delete(key);
      }
      next.delete('page');
      return next;
    });
  }
  function clearFilters() {
    setFilters({
      genres: '',
      platforms: '',
      dates: '',
      minRating: '',
      maxRating: '',
      developers: '',
      publishers: '',
      tags: '',
    });
    setParams((old) => {
      const next = new URLSearchParams(old);
      for (const key of [
        'genres',
        'platforms',
        'dates',
        'minRating',
        'maxRating',
        'developers',
        'publishers',
        'tags',
        'page',
      ])
        next.delete(key);
      return next;
    });
  }
  function applySaved(item: SavedSearch) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(item.query)) {
      if (key === 'search') next.set('q', String(value));
      else next.set(key, String(value));
    }
    if (!next.get('view')) next.set('view', 'popular');
    setParams(next);
    setFilters({
      genres: next.get('genres') ?? '',
      platforms: next.get('platforms') ?? '',
      dates: next.get('dates') ?? '',
      minRating: next.get('minRating') ?? '',
      maxRating: next.get('maxRating') ?? '',
      developers: next.get('developers') ?? '',
      publishers: next.get('publishers') ?? '',
      tags: next.get('tags') ?? '',
    });
  }
  const suggestionList = suggestions.data?.results ?? [];
  const savedList = Array.isArray(saved.data) ? saved.data : [];
  const historyList = Array.isArray(history.data) ? history.data : [];

  return (
    <>
      <section className="hero">
        <div className="page-wrap hero-layout">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-line" /> YOUR GAMES, ALL IN ONE PLACE
            </div>
            <h1>
              Every game has
              <br />
              <em>a story.</em>
            </h1>
            <p>
              Keep track of what you play, remember the worlds you loved, and find your next
              favorite.
            </p>
            <div className="hero-actions">
              <a className="button" href="#browse">
                Explore games
              </a>
              <Link className="button button-ghost" to={user ? '/library' : '/register'}>
                {user ? 'Open my library' : 'Start your collection'}
              </Link>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="hero-card hero-card-back">
              <span>
                THE GAMES
                <br />
                THAT STAY
                <br />
                WITH YOU.
              </span>
            </div>
            <div className="hero-card hero-card-front">
              <div className="card-mark">
                <span />
                <span />
                <span />
                <span />
              </div>
              <strong>
                PLAY.
                <br />
                REMEMBER.
                <br />
                <em>REPEAT.</em>
              </strong>
              <small>YOUR PERSONAL GAME JOURNAL</small>
            </div>
            <div className="hero-stamp">
              G / L<br />
              <span>EST. FOR PLAYERS</span>
            </div>
          </div>
        </div>
        <div className="hero-bottom">
          <div className="page-wrap hero-bottom-inner">
            <span>
              <BookmarkPlus size={16} /> Save the ones on your list
            </span>
            <span>
              <ListChecks size={16} /> Keep your play history in one place
            </span>
            <span className="hero-bottom-right">MADE FOR THE LONG GAME</span>
          </div>
        </div>
      </section>
      <section className="page-wrap browse-section" id="browse">
        <div className="section-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" /> THE CATALOGUE
            </div>
            <h2>
              Find your next game<span>.</span>
            </h2>
            <p>Something familiar, or somewhere completely new.</p>
          </div>
          <div className="autocomplete-wrap">
            <label className="search-box">
              <Search size={19} aria-hidden="true" />
              <span className="sr-only">Search games</span>
              <input
                type="search"
                value={draft}
                maxLength={100}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => window.setTimeout(() => setShowSuggestions(false), 150)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && draft.trim() && user) {
                    recordHistory.mutate(draft.trim());
                    setShowSuggestions(false);
                  }
                  if (event.key === 'Escape') setShowSuggestions(false);
                }}
                placeholder="Search games"
                aria-autocomplete="list"
              />
              {draft && (
                <button type="button" aria-label="Clear search" onClick={() => setDraft('')}>
                  <X size={16} />
                </button>
              )}
            </label>
            {showSuggestions && draft.trim().length >= 2 && suggestionList.length > 0 && (
              <div className="autocomplete-list" role="listbox" aria-label="Search suggestions">
                {suggestionList.map((item) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    key={item.externalId}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      setDraft(item.name);
                      setShowSuggestions(false);
                      if (user) recordHistory.mutate(item.name);
                    }}
                  >
                    {item.name}
                    <small>{item.released?.slice(0, 4) ?? 'TBA'}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="catalogue-bar">
          <div className="tabs" aria-label="Game categories">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={active === tab.id ? 'active' : ''}
                aria-pressed={active === tab.id}
                onClick={() => setView(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="catalogue-note">
            {games.data ? `${games.data.count.toLocaleString()} games` : 'CURATED FOR YOU'}
          </span>
        </div>
        <div className="discover-filters">
          <label>
            Genre slugs
            <input
              value={filters.genres}
              onChange={(event) => setFilters({ ...filters, genres: event.target.value })}
              placeholder="action,rpg"
            />
          </label>
          <label>
            Platform IDs
            <input
              value={filters.platforms}
              onChange={(event) => setFilters({ ...filters, platforms: event.target.value })}
              placeholder="4,187"
            />
          </label>
          <label>
            Date range
            <input
              value={filters.dates}
              onChange={(event) => setFilters({ ...filters, dates: event.target.value })}
              placeholder="2024-01-01,2025-12-31"
            />
          </label>
          <label>
            Min rating
            <input
              type="number"
              min="0"
              max="5"
              step="0.1"
              value={filters.minRating}
              onChange={(event) => setFilters({ ...filters, minRating: event.target.value })}
            />
          </label>
          <label>
            Max rating
            <input
              type="number"
              min="0"
              max="5"
              step="0.1"
              value={filters.maxRating}
              onChange={(event) => setFilters({ ...filters, maxRating: event.target.value })}
            />
          </label>
          <label>
            Developer
            <input
              value={filters.developers}
              onChange={(event) => setFilters({ ...filters, developers: event.target.value })}
              placeholder="valve-software"
            />
          </label>
          <label>
            Publisher
            <input
              value={filters.publishers}
              onChange={(event) => setFilters({ ...filters, publishers: event.target.value })}
              placeholder="sony-interactive-entertainment"
            />
          </label>
          <label>
            Tags
            <input
              value={filters.tags}
              onChange={(event) => setFilters({ ...filters, tags: event.target.value })}
              placeholder="singleplayer,indie"
            />
          </label>
          <div className="library-heading-actions">
            <button type="button" className="button button-small" onClick={applyFilters}>
              Apply filters
            </button>
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={clearFilters}
            >
              Clear
            </button>
          </div>
        </div>
        {user && (
          <div className="chip-row">
            <label>
              <span className="sr-only">Save this search</span>
              <input
                value={savedName}
                maxLength={100}
                onChange={(event) => setSavedName(event.target.value)}
                placeholder="Name this search"
              />
            </label>
            <button
              type="button"
              className="button button-outline button-small"
              disabled={!savedName.trim() || saveSearch.isPending}
              onClick={() => saveSearch.mutate()}
            >
              <Save size={14} /> Save search
            </button>
            {saveSearch.error && <ErrorNotice message={saveSearch.error.message} />}
          </div>
        )}
        {savedList.length > 0 && (
          <div className="chip-row" aria-label="Saved searches">
            <span className="catalogue-note">SAVED</span>
            {savedList.map((item) => (
              <span
                key={item.id}
                className="chip-button"
                style={{ display: 'inline-flex', gap: 6 }}
              >
                <button
                  type="button"
                  className="chip-button"
                  style={{ border: 0, padding: 0 }}
                  onClick={() => applySaved(item)}
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  className="chip-button"
                  style={{ border: 0, padding: 0 }}
                  aria-label={`Delete saved search ${item.name}`}
                  onClick={() => removeSaved.mutate(item.id)}
                >
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        {historyList.length > 0 && (
          <div className="chip-row" aria-label="Recent searches">
            <span className="catalogue-note">RECENT</span>
            {historyList.map((item) => (
              <button
                key={item.id}
                type="button"
                className="chip-button"
                onClick={() => setDraft(item.query)}
              >
                {item.query}
              </button>
            ))}
            <button type="button" className="chip-button" onClick={() => clearHistory.mutate()}>
              Clear history
            </button>
          </div>
        )}
        {games.isPending ? (
          <GameSkeletons />
        ) : games.error ? (
          <ErrorNotice message={games.error.message} retry={() => void games.refetch()} />
        ) : games.data.results.length ? (
          <>
            <div className="game-grid">
              {games.data.results.map((game) => (
                <GameCard
                  key={game.externalId}
                  game={game}
                  onNavigate={() => {
                    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
                  }}
                />
              ))}
            </div>
            <div className="pagination">
              <button
                className="button button-outline button-small"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="button button-outline button-small"
                disabled={!games.data.hasNext || page >= 500}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <h3>No games found</h3>
            <p>Try a different search or category.</p>
          </div>
        )}
      </section>
    </>
  );
}
