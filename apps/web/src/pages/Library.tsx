import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Clock3, Heart, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../auth';
import { Artwork, ErrorNotice } from '../components';
import { statuses, type Entry, type LibraryPage, type Status, type Summary } from '../types';

function timeLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`;
}
function localDate(value = new Date()) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
type PlaySession = {
  id: string;
  playedAt: string;
  durationMin: number;
  notes: string | null;
  platform?: string | null;
  progress?: number | null;
  milestone?: string | null;
};

function SessionForm({
  entry,
  onClose,
  session,
}: {
  entry: Entry;
  onClose: () => void;
  session?: PlaySession;
}) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [minutes, setMinutes] = useState(String(session?.durationMin ?? 60));
  const [playedAt, setPlayedAt] = useState(
    localDate(session ? new Date(session.playedAt) : new Date()),
  );
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [platform, setPlatform] = useState(session?.platform ?? '');
  const [progress, setProgress] = useState(
    session?.progress !== null && session?.progress !== undefined ? String(session.progress) : '',
  );
  const [milestone, setMilestone] = useState(session?.milestone ?? '');
  const mutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        playedAt: new Date(playedAt).toISOString(),
        durationMin: Number(minutes),
        notes,
      };
      if (platform.trim()) payload.platform = platform.trim();
      if (progress !== '') payload.progress = Number(progress);
      if (milestone.trim()) payload.milestone = milestone.trim();
      return call(session ? `/library/sessions/${session.id}` : `/library/${entry.id}/sessions`, {
        authenticated: true,
        method: session ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['library'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
        client.invalidateQueries({ queryKey: ['sessions', entry.id] }),
        client.invalidateQueries({ queryKey: ['journal'] }),
      ]);
      onClose();
    },
  });
  return (
    <form
      className="session-form"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <div className="session-fields">
        <label>
          When you played
          <input
            required
            type="datetime-local"
            value={playedAt}
            onChange={(event) => setPlayedAt(event.target.value)}
          />
        </label>
        <label>
          Minutes
          <input
            required
            type="number"
            min="1"
            max="1440"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
        <label>
          Platform <span className="optional">optional</span>
          <input
            maxLength={100}
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            placeholder="e.g. PC, Switch"
          />
        </label>
        <label>
          Progress % <span className="optional">optional</span>
          <input
            type="number"
            min="0"
            max="100"
            value={progress}
            onChange={(event) => setProgress(event.target.value)}
          />
        </label>
        <label>
          Milestone <span className="optional">optional</span>
          <input
            maxLength={200}
            value={milestone}
            onChange={(event) => setMilestone(event.target.value)}
            placeholder="e.g. Beat the final boss"
          />
        </label>
      </div>
      <label>
        Notes <span className="optional">optional</span>
        <textarea
          maxLength={5000}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="What happened in this session?"
        />
      </label>
      {mutation.error && <ErrorNotice message={mutation.error.message} />}
      <div className="form-actions">
        <button className="button button-small" disabled={mutation.isPending} type="submit">
          {mutation.isPending ? 'Saving…' : 'Save session'}
        </button>
        <button className="button button-ghost button-small" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function SessionHistory({ entry }: { entry: Entry }) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const sessions = useQuery({
    queryKey: ['sessions', entry.id],
    queryFn: ({ signal }) =>
      call<PlaySession[]>(`/library/${entry.id}/sessions`, { authenticated: true, signal }),
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      call(`/library/sessions/${id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['sessions', entry.id] }),
        client.invalidateQueries({ queryKey: ['library'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
      ]),
  });
  if (sessions.isPending)
    return (
      <p className="session-message" role="status">
        Loading sessions…
      </p>
    );
  if (sessions.error)
    return <ErrorNotice message={sessions.error.message} retry={() => void sessions.refetch()} />;
  if (!sessions.data.length) return <p className="session-message">No sessions logged yet.</p>;
  return (
    <div className="session-history">
      {sessions.data.map((session) => (
        <div key={session.id}>
          {editing === session.id ? (
            <SessionForm entry={entry} session={session} onClose={() => setEditing(null)} />
          ) : (
            <div className="session-history-row">
              <div>
                <strong>{timeLabel(session.durationMin)}</strong>
                <span>
                  {new Date(session.playedAt).toLocaleString()}
                  {session.platform ? ` · ${session.platform}` : ''}
                  {session.progress !== null && session.progress !== undefined
                    ? ` · ${session.progress}%`
                    : ''}
                </span>
                {session.milestone && <p className="journal-milestone">🏁 {session.milestone}</p>}
                {session.notes && <p>{session.notes}</p>}
              </div>
              <div>
                <button type="button" onClick={() => setEditing(session.id)}>
                  Edit
                </button>
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm('Delete this play session?')) remove.mutate(session.id);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
      {remove.error && <ErrorNotice message={remove.error.message} />}
    </div>
  );
}

type EntryChanges = {
  status?: Status;
  ratingHalf?: number | null;
  favorite?: boolean;
  visibility?: Entry['visibility'];
  platform?: string | null;
  notes?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  replayCount?: number;
};

function LibraryRow({
  entry,
  queryKey,
  selected,
  onToggle,
}: {
  entry: Entry;
  queryKey: readonly unknown[];
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [logging, setLogging] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [platform, setPlatform] = useState(entry.platform ?? '');
  const [notes, setNotes] = useState(entry.notes ?? '');
  const [startedAt, setStartedAt] = useState(entry.startedAt?.slice(0, 10) ?? '');
  const [completedAt, setCompletedAt] = useState(entry.completedAt?.slice(0, 10) ?? '');
  const [replayCount, setReplayCount] = useState(String(entry.replayCount ?? 0));
  const update = useMutation({
    mutationFn: (changes: EntryChanges) =>
      call<Entry>(`/library/${entry.id}`, {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify({ version: entry.version, ...changes }),
      }),
    onMutate: async (changes) => {
      await client.cancelQueries({ queryKey });
      const previous = client.getQueryData<LibraryPage>(queryKey);
      if (previous)
        client.setQueryData<LibraryPage>(queryKey, {
          ...previous,
          items: previous.items.map((item) =>
            item.id === entry.id ? { ...item, ...changes } : item,
          ),
        });
      return { previous };
    },
    onError: (_error, _changes, context) => {
      if (context?.previous) client.setQueryData(queryKey, context.previous);
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['library'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
      ]),
  });
  const remove = useMutation({
    mutationFn: () => call(`/library/${entry.id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['library'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
      ]),
  });
  return (
    <article className="library-item">
      <div className="library-row">
        <input
          type="checkbox"
          aria-label={`Select ${entry.game.name}`}
          checked={selected}
          onChange={() => onToggle(entry.id)}
        />
        <Link
          className="library-art-link"
          to={`/games/${entry.game.rawgId}`}
          aria-label={`View ${entry.game.name}`}
        >
          <Artwork src={entry.game.coverUrl} name={entry.game.name} />
        </Link>
        <div className="library-title">
          <Link to={`/games/${entry.game.rawgId}`}>
            <h3>{entry.game.name}</h3>
          </Link>
          <p>
            <Clock3 size={14} /> {timeLabel(entry.totalMinutes)} played
            {entry.platform ? ` · ${entry.platform}` : ''}
          </p>
        </div>
        <div className="library-controls">
          <label>
            <span className="sr-only">Status for {entry.game.name}</span>
            <select
              value={entry.status}
              disabled={update.isPending}
              onChange={(event) => update.mutate({ status: event.target.value as Status })}
            >
              {statuses.map((status) => (
                <option value={status.value} key={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Rating for {entry.game.name}</span>
            <select
              value={entry.ratingHalf ?? ''}
              disabled={update.isPending}
              onChange={(event) =>
                update.mutate({
                  ratingHalf: event.target.value ? Number(event.target.value) : null,
                })
              }
            >
              <option value="">Rate</option>
              {Array.from({ length: 10 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {((index + 1) / 2).toFixed(1)} / 5
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Visibility for {entry.game.name}</span>
            <select
              value={entry.visibility}
              disabled={update.isPending}
              onChange={(event) =>
                update.mutate({ visibility: event.target.value as Entry['visibility'] })
              }
            >
              <option value="PRIVATE">Private</option>
              <option value="FOLLOWERS">Followers</option>
              <option value="PUBLIC">Public</option>
            </select>
          </label>
          <button
            type="button"
            className={`icon-button ${entry.favorite ? 'favorite-active' : ''}`}
            aria-label={`Favorite ${entry.game.name}`}
            aria-pressed={entry.favorite}
            disabled={update.isPending}
            onClick={() => update.mutate({ favorite: !entry.favorite })}
          >
            <Heart size={17} fill={entry.favorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="button button-outline button-small"
            onClick={() => setLogging(!logging)}
          >
            <Plus size={14} /> Log time
          </button>
          <button
            type="button"
            className="button button-ghost button-small"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
          >
            Sessions
          </button>
          <button
            type="button"
            className="button button-ghost button-small"
            aria-expanded={showDetails}
            onClick={() => setShowDetails(!showDetails)}
          >
            Details
          </button>
          <button
            type="button"
            className="button button-ghost button-small danger-button"
            disabled={remove.isPending}
            aria-label={`Remove ${entry.game.name}`}
            onClick={() => {
              if (window.confirm(`Remove ${entry.game.name} and its sessions from your library?`))
                remove.mutate();
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      {logging && <SessionForm entry={entry} onClose={() => setLogging(false)} />}
      {showHistory && <SessionHistory entry={entry} />}
      {showDetails && (
        <form
          className="session-form"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate({
              platform: platform.trim() || null,
              notes: notes.trim() || null,
              startedAt: startedAt || null,
              completedAt: completedAt || null,
              replayCount: Number(replayCount) || 0,
            });
            setShowDetails(false);
          }}
        >
          <div className="session-fields">
            <label>
              Platform played on
              <input
                maxLength={100}
                value={platform}
                onChange={(event) => setPlatform(event.target.value)}
                placeholder="e.g. PC"
              />
            </label>
            <label>
              Started
              <input
                type="date"
                value={startedAt}
                onChange={(event) => setStartedAt(event.target.value)}
              />
            </label>
            <label>
              Completed
              <input
                type="date"
                value={completedAt}
                onChange={(event) => setCompletedAt(event.target.value)}
              />
            </label>
            <label>
              Replay count
              <input
                type="number"
                min="0"
                max="10000"
                value={replayCount}
                onChange={(event) => setReplayCount(event.target.value)}
              />
            </label>
          </div>
          <label>
            Personal notes
            <textarea
              maxLength={5000}
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <div className="form-actions">
            <button className="button button-small" type="submit" disabled={update.isPending}>
              Save details
            </button>
            <button
              className="button button-ghost button-small"
              type="button"
              onClick={() => setShowDetails(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {update.error && <ErrorNotice message={update.error.message} />}
      {remove.error && <ErrorNotice message={remove.error.message} />}
    </article>
  );
}

export default function Library() {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const [filter, setFilter] = useState('ALL');
  const [sort, setSort] = useState<'updated' | 'rating' | 'name' | 'status'>('updated');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<Status>('COMPLETED');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const query = new URLSearchParams({ page: String(page), sort });
  if (filter !== 'ALL') query.set('status', filter);
  if (debouncedSearch.trim()) query.set('search', debouncedSearch.trim());
  const queryKey = ['library', user?.id, filter, debouncedSearch, page, sort] as const;
  const library = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      call<LibraryPage>(`/library?${query}`, { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const summary = useQuery({
    queryKey: ['summary', user?.id],
    queryFn: ({ signal }) => call<Summary>('/analytics/summary', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const bulk = useMutation({
    mutationFn: () =>
      call<{ updated: number }>('/library/bulk', {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify({ ids: [...selected], status: bulkStatus }),
      }),
    onSuccess: async () => {
      setSelected(new Set());
      await Promise.all([
        client.invalidateQueries({ queryKey: ['library'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
      ]);
    },
  });
  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading your library…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state large-empty">
          <div className="eyebrow">
            <span className="eyebrow-line" /> YOUR SPACE
          </div>
          <h1>
            Your games belong here<span>.</span>
          </h1>
          <p>Sign in to save games, track your progress, and keep a record of your time playing.</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
          <Link className="text-link" to="/register">
            Create an account
          </Link>
        </div>
      </div>
    );
  const entries = library.data?.items ?? [];
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div className="page-wrap library-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> YOUR PERSONAL COLLECTION
        </div>
        <div className="page-heading-line">
          <div>
            <h1>
              My library<span>.</span>
            </h1>
            <p>All the games you’ve played, and the ones still to come.</p>
          </div>
          <div className="library-heading-actions">
            <Link className="button button-outline button-small" to="/analytics">
              Insights
            </Link>
            <Link className="button button-outline button-small" to="/recommendations">
              For you
            </Link>
            <Link className="button button-small" to="/">
              Find games
            </Link>
          </div>
        </div>
      </div>
      {summary.data && (
        <div className="stats-strip">
          <div>
            <span>GAMES PLAYED</span>
            <strong>{summary.data.played}</strong>
          </div>
          <div>
            <span>COMPLETED</span>
            <strong>{summary.data.completed}</strong>
          </div>
          <div>
            <span>TIME LOGGED</span>
            <strong>{timeLabel(summary.data.totalMinutes)}</strong>
          </div>
          <div>
            <span>IN YOUR WISHLIST</span>
            <strong>{summary.data.counts.WISHLIST ?? 0}</strong>
          </div>
        </div>
      )}
      <div className="library-toolbar">
        <div>
          <h2>Your games</h2>
          <p>
            {library.data
              ? `${library.data.total} matching ${library.data.total === 1 ? 'game' : 'games'}`
              : 'Your collection'}
          </p>
        </div>
        <div className="library-filters">
          <label className="search-box compact">
            <Search size={18} />
            <span className="sr-only">Search your library</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search your library"
            />
          </label>
          <label>
            <span className="sr-only">Filter by status</span>
            <select
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All statuses</option>
              {statuses.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort library</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as typeof sort);
                setPage(1);
              }}
            >
              <option value="updated">Recently updated</option>
              <option value="rating">Highest rated</option>
              <option value="name">Title A–Z</option>
              <option value="status">Status</option>
            </select>
          </label>
        </div>
      </div>
      {selected.size > 0 && (
        <div className="bulk-bar notice">
          <span>{selected.size} selected</span>
          <label>
            Bulk status{' '}
            <select
              value={bulkStatus}
              onChange={(event) => setBulkStatus(event.target.value as Status)}
            >
              {statuses.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button button-small"
            disabled={bulk.isPending}
            onClick={() => bulk.mutate()}
          >
            {bulk.isPending ? 'Updating…' : 'Update selected'}
          </button>
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
          {bulk.error && <ErrorNotice message={bulk.error.message} />}
        </div>
      )}
      {library.isPending ? (
        <div className="loading-page" role="status">
          Loading your games…
        </div>
      ) : library.error ? (
        <ErrorNotice message={library.error.message} retry={() => void library.refetch()} />
      ) : entries.length ? (
        <>
          <div className="library-list">
            {entries.map((entry) => (
              <LibraryRow
                key={entry.id}
                entry={entry}
                queryKey={queryKey}
                selected={selected.has(entry.id)}
                onToggle={toggle}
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
              disabled={!library.data.hasNext}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <div className="empty-state library-empty">
          <h3>
            {search || filter !== 'ALL'
              ? 'No games match those filters'
              : 'Your story starts with a game'}
          </h3>
          <p>
            {search || filter !== 'ALL'
              ? 'Try another search or status.'
              : 'Explore the catalogue and save something to your wishlist.'}
          </p>
          {!search && filter === 'ALL' && (
            <Link className="button button-outline button-small" to="/">
              Explore games
            </Link>
          )}
        </div>
      )}
      <p className="library-footnote">
        Playtime is calculated from your logged sessions. Removing a game also removes its sessions.
      </p>
    </div>
  );
}
