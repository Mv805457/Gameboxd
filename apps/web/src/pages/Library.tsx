import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Clock3, Heart, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../auth';
import { Artwork, ErrorNotice } from '../components';
import { statuses, type Entry, type LibraryPage, type Status, type Summary } from '../types';

function timeLabel(minutes: number) { const hours = Math.floor(minutes / 60); const rest = minutes % 60; return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`; }
function localDate(value = new Date()) { return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); }
type PlaySession = { id: string; playedAt: string; durationMin: number; notes: string | null };

function SessionForm({ entry, onClose, session }: { entry: Entry; onClose: () => void; session?: PlaySession }) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [minutes, setMinutes] = useState(String(session?.durationMin ?? 60));
  const [playedAt, setPlayedAt] = useState(localDate(session ? new Date(session.playedAt) : new Date()));
  const [notes, setNotes] = useState(session?.notes ?? '');
  const mutation = useMutation({ mutationFn: () => call(session ? `/library/sessions/${session.id}` : `/library/${entry.id}/sessions`, { authenticated: true, method: session ? 'PATCH' : 'POST', body: JSON.stringify({ playedAt: new Date(playedAt).toISOString(), durationMin: Number(minutes), notes }) }), onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['library'] }), client.invalidateQueries({ queryKey: ['summary'] }), client.invalidateQueries({ queryKey: ['sessions', entry.id] })]); onClose(); } });
  return <form className="session-form" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><div className="session-fields"><label>When you played<input required type="datetime-local" value={playedAt} onChange={(event) => setPlayedAt(event.target.value)} /></label><label>Minutes<input required type="number" min="1" max="1440" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label></div><label>Notes <span className="optional">optional</span><textarea maxLength={5000} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What happened in this session?" /></label>{mutation.error && <ErrorNotice message={mutation.error.message} />}<div className="form-actions"><button className="button button-small" disabled={mutation.isPending} type="submit">{mutation.isPending ? 'Saving…' : 'Save session'}</button><button className="button button-ghost button-small" type="button" onClick={onClose}>Cancel</button></div></form>;
}

function SessionHistory({ entry }: { entry: Entry }) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const sessions = useQuery({ queryKey: ['sessions', entry.id], queryFn: ({ signal }) => call<PlaySession[]>(`/library/${entry.id}/sessions`, { authenticated: true, signal }) });
  const remove = useMutation({ mutationFn: (id: string) => call(`/library/sessions/${id}`, { authenticated: true, method: 'DELETE' }), onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ['sessions', entry.id] }), client.invalidateQueries({ queryKey: ['library'] }), client.invalidateQueries({ queryKey: ['summary'] })]) });
  if (sessions.isPending) return <p className="session-message" role="status">Loading sessions…</p>;
  if (sessions.error) return <ErrorNotice message={sessions.error.message} retry={() => void sessions.refetch()} />;
  if (!sessions.data.length) return <p className="session-message">No sessions logged yet.</p>;
  return <div className="session-history">{sessions.data.map((session) => <div key={session.id}>{editing === session.id ? <SessionForm entry={entry} session={session} onClose={() => setEditing(null)} /> : <div className="session-history-row"><div><strong>{timeLabel(session.durationMin)}</strong><span>{new Date(session.playedAt).toLocaleString()}</span>{session.notes && <p>{session.notes}</p>}</div><div><button type="button" onClick={() => setEditing(session.id)}>Edit</button><button type="button" disabled={remove.isPending} onClick={() => { if (window.confirm('Delete this play session?')) remove.mutate(session.id); }}>Delete</button></div></div>}</div>)}{remove.error && <ErrorNotice message={remove.error.message} />}</div>;
}

function LibraryRow({ entry, queryKey }: { entry: Entry; queryKey: readonly unknown[] }) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [logging, setLogging] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const update = useMutation({
    mutationFn: (changes: { status?: Status; ratingHalf?: number | null; favorite?: boolean; visibility?: Entry['visibility'] }) => call<Entry>(`/library/${entry.id}`, { authenticated: true, method: 'PATCH', body: JSON.stringify({ version: entry.version, ...changes }) }),
    onMutate: async (changes) => { await client.cancelQueries({ queryKey }); const previous = client.getQueryData<LibraryPage>(queryKey); if (previous) client.setQueryData<LibraryPage>(queryKey, { ...previous, items: previous.items.map((item) => item.id === entry.id ? { ...item, ...changes } : item) }); return { previous }; },
    onError: (_error, _status, context) => { if (context?.previous) client.setQueryData(queryKey, context.previous); },
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ['library'] }), client.invalidateQueries({ queryKey: ['summary'] })]),
  });
  const remove = useMutation({ mutationFn: () => call(`/library/${entry.id}`, { authenticated: true, method: 'DELETE' }), onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ['library'] }), client.invalidateQueries({ queryKey: ['summary'] })]) });
  return <article className="library-item"><div className="library-row"><Link className="library-art-link" to={`/games/${entry.game.rawgId}`} aria-label={`View ${entry.game.name}`}><Artwork src={entry.game.coverUrl} name={entry.game.name} /></Link><div className="library-title"><Link to={`/games/${entry.game.rawgId}`}><h3>{entry.game.name}</h3></Link><p><Clock3 size={14} /> {timeLabel(entry.totalMinutes)} played</p></div><div className="library-controls"><label><span className="sr-only">Status for {entry.game.name}</span><select value={entry.status} disabled={update.isPending} onChange={(event) => update.mutate({ status: event.target.value as Status })}>{statuses.map((status) => <option value={status.value} key={status.value}>{status.label}</option>)}</select></label><label><span className="sr-only">Rating for {entry.game.name}</span><select value={entry.ratingHalf ?? ''} disabled={update.isPending} onChange={(event) => update.mutate({ ratingHalf: event.target.value ? Number(event.target.value) : null })}><option value="">Rate</option>{Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{((index + 1) / 2).toFixed(1)} / 5</option>)}</select></label><label><span className="sr-only">Visibility for {entry.game.name}</span><select value={entry.visibility} disabled={update.isPending} onChange={(event) => update.mutate({ visibility: event.target.value as Entry['visibility'] })}><option value="PRIVATE">Private</option><option value="FOLLOWERS">Followers</option><option value="PUBLIC">Public</option></select></label><button type="button" className={`icon-button ${entry.favorite ? 'favorite-active' : ''}`} aria-label={`Favorite ${entry.game.name}`} aria-pressed={entry.favorite} disabled={update.isPending} onClick={() => update.mutate({ favorite: !entry.favorite })}><Heart size={17} fill={entry.favorite ? 'currentColor' : 'none'} /></button><button type="button" className="button button-outline button-small" onClick={() => setLogging(!logging)}><Plus size={15} /> Log time</button><button type="button" className="button button-ghost button-small" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>{showHistory ? 'Hide history' : 'History'}</button><button type="button" className="icon-button danger-button" aria-label={`Remove ${entry.game.name} from library`} title="Remove from library" disabled={remove.isPending} onClick={() => { if (window.confirm(`Remove ${entry.game.name} and its play sessions from your library?`)) remove.mutate(); }}><Trash2 size={17} /></button></div></div>{update.error && <ErrorNotice message={update.error.message} />}{remove.error && <ErrorNotice message={remove.error.message} />}{logging && <SessionForm entry={entry} onClose={() => setLogging(false)} />}{showHistory && <SessionHistory entry={entry} />}</article>;
}

export default function Library() {
  const { call, user, loading } = useAuth();
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const timer = window.setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 300); return () => window.clearTimeout(timer); }, [search]);
  const query = new URLSearchParams({ page: String(page) });
  if (filter !== 'ALL') query.set('status', filter);
  if (debouncedSearch.trim()) query.set('search', debouncedSearch.trim());
  const queryKey = ['library', user?.id, filter, debouncedSearch, page] as const;
  const library = useQuery({ queryKey, queryFn: ({ signal }) => call<LibraryPage>(`/library?${query}`, { authenticated: true, signal }), enabled: Boolean(user) });
  const summary = useQuery({ queryKey: ['summary', user?.id], queryFn: ({ signal }) => call<Summary>('/analytics/summary', { authenticated: true, signal }), enabled: Boolean(user) });
  if (loading) return <div className="page-wrap loading-page" role="status">Loading your library…</div>;
  if (!user) return <div className="page-wrap page-space"><div className="empty-state large-empty"><div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div><h1>Your games belong here<span>.</span></h1><p>Sign in to save games, track your progress, and keep a record of your time playing.</p><Link className="button" to="/login">Sign in</Link><Link className="text-link" to="/register">Create an account</Link></div></div>;
  const entries = library.data?.items ?? [];
  return <div className="page-wrap library-page"><div className="page-heading"><div className="eyebrow"><span className="eyebrow-line" /> YOUR PERSONAL COLLECTION</div><div className="page-heading-line"><div><h1>My library<span>.</span></h1><p>All the games you’ve played, and the ones still to come.</p></div><div className="library-heading-actions"><Link className="button button-outline button-small" to="/analytics">Insights</Link><Link className="button button-outline button-small" to="/recommendations">For you</Link><Link className="button button-small" to="/">Find games</Link></div></div></div>
    {summary.data && <div className="stats-strip"><div><span>GAMES PLAYED</span><strong>{summary.data.played}</strong></div><div><span>COMPLETED</span><strong>{summary.data.completed}</strong></div><div><span>TIME LOGGED</span><strong>{timeLabel(summary.data.totalMinutes)}</strong></div><div><span>IN YOUR WISHLIST</span><strong>{summary.data.counts.WISHLIST ?? 0}</strong></div></div>}
    <div className="library-toolbar"><div><h2>Your games</h2><p>{library.data ? `${library.data.total} matching ${library.data.total === 1 ? 'game' : 'games'}` : 'Your collection'}</p></div><div className="library-filters"><label className="search-box compact"><Search size={18} /><span className="sr-only">Search your library</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your library" /></label><label><span className="sr-only">Filter by status</span><select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}><option value="ALL">All statuses</option>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select></label></div></div>
    {library.isPending ? <div className="loading-page" role="status">Loading your games…</div> : library.error ? <ErrorNotice message={library.error.message} retry={() => void library.refetch()} /> : entries.length ? <><div className="library-list">{entries.map((entry) => <LibraryRow key={entry.id} entry={entry} queryKey={queryKey} />)}</div><div className="pagination"><button className="button button-outline button-small" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className="button button-outline button-small" disabled={!library.data.hasNext} onClick={() => setPage(page + 1)}>Next</button></div></> : <div className="empty-state library-empty"><h3>{search || filter !== 'ALL' ? 'No games match those filters' : 'Your story starts with a game'}</h3><p>{search || filter !== 'ALL' ? 'Try another search or status.' : 'Explore the catalogue and save something to your wishlist.'}</p>{!search && filter === 'ALL' && <Link className="button button-outline button-small" to="/">Explore games</Link>}</div>}
    <p className="library-footnote">Playtime is calculated from your logged sessions. Removing a game also removes its sessions.</p>
  </div>;
}
