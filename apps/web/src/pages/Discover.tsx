import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookmarkPlus, ListChecks, Search, X } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice, GameCard, GameSkeletons } from '../components';
import type { GamePage } from '../types';

const tabs = [
  { id: 'popular', label: 'Popular' },
  { id: 'rated', label: 'Top rated' },
  { id: 'recent', label: 'New releases' },
  { id: 'upcoming', label: 'Coming soon' },
];
function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function Discover() {
  const { call, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const active = tabs.some((tab) => tab.id === params.get('view'))
    ? params.get('view')!
    : 'popular';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [draft, setDraft] = useState(query);
  const searchTimer = useRef<number | null>(null);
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
  const apiParams = new URLSearchParams({
    page: String(page),
    page_size: '20',
    ordering:
      active === 'rated'
        ? '-rating'
        : active === 'recent'
          ? '-released'
          : active === 'upcoming'
            ? 'released'
            : '-added',
  });
  if (query) apiParams.set('search', query);
  const now = new Date();
  if (active === 'recent') {
    const from = new Date(now);
    from.setUTCMonth(from.getUTCMonth() - 6);
    apiParams.set('dates', `${day(from)},${day(now)}`);
  }
  if (active === 'upcoming') {
    const until = new Date(now);
    until.setUTCMonth(until.getUTCMonth() + 6);
    apiParams.set('dates', `${day(now)},${day(until)}`);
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
          <label className="search-box">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Search games</span>
            <input
              type="search"
              value={draft}
              maxLength={100}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Search games"
            />
            {draft && (
              <button type="button" aria-label="Clear search" onClick={() => setDraft('')}>
                <X size={16} />
              </button>
            )}
          </label>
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
