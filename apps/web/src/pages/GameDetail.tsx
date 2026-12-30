import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookmarkPlus, Check, ExternalLink, FolderPlus, Star } from 'lucide-react';
import { useAuth } from '../auth';
import { Artwork, ErrorNotice, GameCard } from '../components';
import type { Entry, Game, LibraryPage } from '../types';
import Reviews from './Reviews';

function safeWebsite(value: string | null) {
  try {
    const url = new URL(value ?? '');
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export default function GameDetail() {
  const { id } = useParams();
  const { call, user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [selectedCollection, setSelectedCollection] = useState('');
  const [collectionAdded, setCollectionAdded] = useState(false);
  const game = useQuery({
    queryKey: ['game', id],
    queryFn: ({ signal }) => call<Game>(`/games/${id}`, { signal }),
  });
  const similar = useQuery({
    queryKey: ['game-similar', id],
    queryFn: ({ signal }) => call<{ results: Game[] }>(`/games/${id}/similar`, { signal }),
    enabled: Boolean(game.data),
  });
  const library = useQuery({
    queryKey: ['library', user?.id, 'game', id],
    queryFn: ({ signal }) =>
      call<LibraryPage>(`/library?externalId=${id}`, { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const collections = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: ({ signal }) =>
      call<{ id: string; name: string }[]>('/collections', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const add = useMutation({
    mutationFn: () =>
      call<Entry>('/library', {
        method: 'POST',
        authenticated: true,
        body: JSON.stringify({ externalId: Number(id), status: 'WISHLIST' }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['library'] }),
  });
  const addToCollection = useMutation({
    mutationFn: (collectionId: string) =>
      call(`/collections/${collectionId}/games`, {
        method: 'PUT',
        authenticated: true,
        body: JSON.stringify({ externalId: Number(id) }),
      }),
    onSuccess: async () => {
      setCollectionAdded(true);
      await queryClient.invalidateQueries({ queryKey: ['collections'] });
    },
  });
  if (game.isPending)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading game…
      </div>
    );
  if (game.error)
    return (
      <div className="page-wrap page-space">
        <ErrorNotice message={game.error.message} retry={() => void game.refetch()} />
      </div>
    );
  const data = game.data;
  const saved = library.data?.items.find((entry) => entry.game.rawgId === data.externalId);
  const site = safeWebsite(data.website);
  const heroImage = data.backgroundUrl || data.coverUrl;
  const screenshots = data.screenshots ?? [];
  const tags = data.tags ?? [];
  const stores = (data.stores ?? []).filter((store) => store.url && safeWebsite(store.url));
  return (
    <div className="page-wrap detail-page">
      {heroImage && (
        <div
          className="detail-backdrop"
          aria-hidden="true"
          style={{
            backgroundImage: `url(${heroImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            height: 180,
            borderRadius: 10,
            marginBottom: 18,
            opacity: 0.65,
          }}
        />
      )}
      <Link className="back-link" to="/">
        <ArrowLeft size={16} /> Back to discover
      </Link>
      <div className="detail-grid">
        <div>
          <Artwork src={data.coverUrl} name={data.name} className="detail-art" />
          <div className="detail-action">
            {loading ? (
              <span>Checking your library…</span>
            ) : !user ? (
              <Link className="button full-width" to="/login">
                <BookmarkPlus size={17} /> Sign in to save
              </Link>
            ) : saved ? (
              <Link className="button button-outline full-width" to="/library">
                <Check size={17} /> In your library
              </Link>
            ) : (
              <button
                className="button full-width"
                type="button"
                disabled={add.isPending || library.isPending || Boolean(library.error)}
                onClick={() => add.mutate()}
              >
                <BookmarkPlus size={17} /> {add.isPending ? 'Saving…' : 'Add to wishlist'}
              </button>
            )}
            {library.error && (
              <ErrorNotice message="Could not check your library. Please reload." />
            )}
            {add.error && <ErrorNotice message={add.error.message} />}
            {user && collections.data && collections.data.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <select
                  aria-label="Choose collection"
                  value={selectedCollection}
                  onChange={(event) => {
                    setSelectedCollection(event.target.value);
                    setCollectionAdded(false);
                  }}
                  style={{ flex: 1 }}
                >
                  <option value="">Add to collection…</option>
                  {collections.data.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="button button-outline button-small"
                  aria-label="Add to collection"
                  disabled={!selectedCollection || addToCollection.isPending}
                  onClick={() => addToCollection.mutate(selectedCollection)}
                >
                  <FolderPlus size={15} />
                </button>
              </div>
            )}
            {collectionAdded && (
              <p className="success-text" style={{ marginTop: 8 }} role="status">
                Added to collection.
              </p>
            )}
            {addToCollection.error && <ErrorNotice message={addToCollection.error.message} />}
          </div>
        </div>
        <div className="detail-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" /> GAME DETAILS
          </div>
          <h1>
            {data.name}
            <span>.</span>
          </h1>
          <div className="detail-meta">
            <span>
              {data.released
                ? new Date(`${data.released}T00:00:00Z`).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })
                : 'Release date TBA'}
            </span>
            {data.externalRating !== null && data.externalRating > 0 && (
              <span>
                <Star size={15} fill="currentColor" /> {data.externalRating.toFixed(1)}{' '}
                <small>RAWG rating</small>
              </span>
            )}
          </div>
          <div className="tag-row">
            {data.genres.map((genre) => (
              <span className="tag" key={genre.id}>
                {genre.name}
              </span>
            ))}
            {tags.slice(0, 8).map((tag) => (
              <span className="tag" key={`tag-${tag.id}`}>
                {tag.name}
              </span>
            ))}
          </div>
          <div className="detail-description">
            <h2>About this game</h2>
            <p>{data.description || 'A description is not available for this game yet.'}</p>
          </div>
          <dl className="metadata-grid">
            <div>
              <dt>Platforms</dt>
              <dd>{data.platforms.join(', ') || 'Not available'}</dd>
            </div>
            <div>
              <dt>Developers</dt>
              <dd>{data.developers.join(', ') || 'Not available'}</dd>
            </div>
            <div>
              <dt>Publishers</dt>
              <dd>{data.publishers.join(', ') || 'Not available'}</dd>
            </div>
          </dl>
          {site && (
            <a className="external-link" href={site} target="_blank" rel="noreferrer">
              Official website <ExternalLink size={15} />
            </a>
          )}
          {stores.length > 0 && (
            <div className="tag-row" style={{ marginTop: 12 }}>
              {stores.map((store) => (
                <a
                  key={store.id}
                  className="tag"
                  href={safeWebsite(store.url)!}
                  target="_blank"
                  rel="noreferrer"
                >
                  {store.name} <ExternalLink size={12} />
                </a>
              ))}
            </div>
          )}
          {screenshots.length > 0 && (
            <div className="screenshot-grid" style={{ marginTop: 22 }}>
              <h2>Screenshots</h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                  gap: 10,
                  marginTop: 10,
                }}
              >
                {screenshots.slice(0, 6).map((shot) => (
                  <img
                    key={shot.id}
                    src={shot.image}
                    alt={`${data.name} screenshot`}
                    loading="lazy"
                    style={{ width: '100%', borderRadius: 6 }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {similar.data && similar.data.results.length > 0 && (
        <section className="similar-games" style={{ marginTop: 36 }}>
          <h2>Similar games</h2>
          <div className="game-grid">
            {similar.data.results.map((item) => (
              <GameCard key={item.externalId} game={item} />
            ))}
          </div>
        </section>
      )}
      <Reviews externalId={data.externalId} />
    </div>
  );
}
