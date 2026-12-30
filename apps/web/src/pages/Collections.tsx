import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FolderPlus, Trash2 } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type CollectionGame = {
  addedAt: string;
  id: string;
  rawgId: number;
  name: string;
  coverUrl: string | null;
  releasedAt: string | null;
};
type CollectionSummary = {
  id: string;
  name: string;
  description: string | null;
  visibility: 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC';
  user: { id: string; username: string; displayName: string | null };
  _count: { games: number };
  games: { game: { rawgId: number; name: string; coverUrl: string | null } }[];
};
type CollectionDetail = {
  id: string;
  name: string;
  description: string | null;
  visibility: 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC';
  user: { id: string; username: string; displayName: string | null };
  games: CollectionGame[];
  isOwner: boolean;
};

export function CollectionsList() {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'PRIVATE' | 'FOLLOWERS' | 'PUBLIC'>('PRIVATE');

  const collections = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: ({ signal }) =>
      call<CollectionSummary[]>('/collections', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const create = useMutation({
    mutationFn: () =>
      call<CollectionSummary>('/collections', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ name, description: description.trim() || null, visibility }),
      }),
    onSuccess: async () => {
      setName('');
      setDescription('');
      await client.invalidateQueries({ queryKey: ['collections'] });
    },
  });

  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading collections…
      </div>
    );
  if (!user) {
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to curate collections</h1>
          <p>Organize games into private lists or share public collections with friends.</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrap library-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> CURATED LISTS
        </div>
        <h1>
          Collections<span>.</span>
        </h1>
        <p>Group your favorite games into themed lists and share the public ones.</p>
      </div>

      <form
        className="review-form"
        style={{ marginTop: 32 }}
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <div className="review-form-heading">
          <h3>
            <FolderPlus size={16} style={{ verticalAlign: -3, marginRight: 6 }} />
            New collection
          </h3>
        </div>
        <div className="review-fields">
          <label>
            Visibility
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC')}
            >
              <option value="PRIVATE">Private</option>
              <option value="FOLLOWERS">Followers</option>
              <option value="PUBLIC">Public</option>
            </select>
          </label>
          <label>
            Name
            <input
              type="text"
              required
              maxLength={100}
              placeholder="e.g. Cozy Rainy-Day RPGs"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                borderRadius: 5,
                padding: '10px 12px',
              }}
            />
          </label>
        </div>
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            marginTop: 12,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          Description <span className="optional">(optional)</span>
          <textarea
            maxLength={1000}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              borderRadius: 5,
              padding: '10px 12px',
            }}
          />
        </label>
        <div className="form-actions">
          <button
            type="submit"
            className="button button-small"
            disabled={create.isPending || !name.trim()}
          >
            {create.isPending ? 'Creating…' : 'Create collection'}
          </button>
        </div>
        {create.error && <ErrorNotice message={create.error.message} />}
      </form>

      {collections.isPending ? (
        <div className="loading-page" role="status">
          Loading collections…
        </div>
      ) : collections.error ? (
        <ErrorNotice message={collections.error.message} retry={() => void collections.refetch()} />
      ) : collections.data.length ? (
        <div className="notification-list">
          {collections.data.map((col) => (
            <article className="notification-row" key={col.id}>
              <div>
                <p>
                  <Link to={`/collections/${col.id}`}>{col.name}</Link> ·{' '}
                  <span>{col.visibility}</span>
                </p>
                {col.description && (
                  <p style={{ color: 'var(--muted)', fontSize: 13 }}>{col.description}</p>
                )}
                <span>
                  {col._count.games} {col._count.games === 1 ? 'game' : 'games'}
                </span>
              </div>
              <Link className="button button-outline button-small" to={`/collections/${col.id}`}>
                Open
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state library-empty">
          <h3>No collections yet</h3>
          <p>Create your first collection above, then add games from any game detail page.</p>
        </div>
      )}
    </div>
  );
}

export function CollectionDetailPage() {
  const { id } = useParams();
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const detail = useQuery({
    queryKey: ['collection', id, user?.id],
    queryFn: ({ signal }) =>
      call<CollectionDetail>(`/collections/${id}`, { authenticated: Boolean(user), signal }),
    enabled: Boolean(id && !loading),
  });
  const updateVisibility = useMutation({
    mutationFn: (visibility: 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC') =>
      call(`/collections/${id}`, {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify({ visibility }),
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['collection', id] }),
        client.invalidateQueries({ queryKey: ['collections'] }),
      ]),
  });
  const removeGame = useMutation({
    mutationFn: (externalId: number) =>
      call(`/collections/${id}/games/${externalId}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['collection', id] }),
        client.invalidateQueries({ queryKey: ['collections'] }),
      ]),
  });
  const removeCollection = useMutation({
    mutationFn: () => call(`/collections/${id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['collections'] });
      navigate('/collections');
    },
  });

  if (detail.isPending)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading collection…
      </div>
    );
  if (detail.error)
    return (
      <div className="page-wrap page-space">
        <ErrorNotice message={detail.error.message} retry={() => void detail.refetch()} />
      </div>
    );
  const col = detail.data;

  return (
    <div className="page-wrap library-page">
      <Link className="back-link" to="/collections">
        <ArrowLeft size={16} /> Back to collections
      </Link>
      <div className="page-heading-line">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> {col.visibility} COLLECTION · @{col.user.username}
          </div>
          <h1 style={{ fontSize: 'clamp(32px, 4vw, 48px)', margin: '14px 0 10px' }}>
            {col.name}
            <span style={{ color: 'var(--accent)' }}>.</span>
          </h1>
          {col.description && (
            <p style={{ color: 'var(--muted)', maxWidth: 620 }}>{col.description}</p>
          )}
        </div>
        <div className="library-heading-actions">
          <button
            type="button"
            className="button button-outline button-small"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          {col.isOwner && (
            <>
              <select
                aria-label="Collection visibility"
                value={col.visibility}
                onChange={(e) =>
                  updateVisibility.mutate(e.target.value as 'PRIVATE' | 'FOLLOWERS' | 'PUBLIC')
                }
              >
                <option value="PRIVATE">Private</option>
                <option value="FOLLOWERS">Followers</option>
                <option value="PUBLIC">Public</option>
              </select>
              <button
                type="button"
                className="button button-outline button-small danger-button"
                disabled={removeCollection.isPending}
                onClick={() => {
                  if (window.confirm('Delete this collection?')) removeCollection.mutate();
                }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </>
          )}
        </div>
      </div>

      {updateVisibility.error && <ErrorNotice message={updateVisibility.error.message} />}
      {removeGame.error && <ErrorNotice message={removeGame.error.message} />}
      {removeCollection.error && <ErrorNotice message={removeCollection.error.message} />}

      {col.games.length ? (
        <div className="game-grid" style={{ marginTop: 36 }}>
          {col.games.map((game) => (
            <div className="game-card" key={game.id}>
              <Link to={`/games/${game.rawgId}`}>
                <div className="artwork">
                  {game.coverUrl ? (
                    <img src={game.coverUrl} alt={game.name} loading="lazy" />
                  ) : (
                    <div className="artwork-fallback">
                      <span>G</span>
                    </div>
                  )}
                </div>
                <div className="game-card-copy">
                  <h3>{game.name}</h3>
                </div>
              </Link>
              {col.isOwner && (
                <button
                  type="button"
                  className="button button-ghost button-small danger-button"
                  style={{ marginTop: 8 }}
                  disabled={removeGame.isPending}
                  onClick={() => removeGame.mutate(game.rawgId)}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state library-empty" style={{ marginTop: 36 }}>
          <h3>No games in this collection</h3>
          <p>Browse games and add them from any game detail page.</p>
          <Link className="button button-outline button-small" to="/">
            Discover games
          </Link>
        </div>
      )}
    </div>
  );
}
