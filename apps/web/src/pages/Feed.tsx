import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type ActivityPage = {
  items: {
    id: string;
    kind: string;
    createdAt: string;
    user: { username: string; displayName: string | null };
    game: { rawgId: number; name: string } | null;
  }[];
  nextCursor: string | null;
};
const actions: Record<string, string> = {
  GAME_STARTED: 'started playing',
  GAME_COMPLETED: 'completed',
  REVIEW_PUBLISHED: 'reviewed',
  COLLECTION_CREATED: 'created a collection',
  FAVORITE_ADDED: 'favorited',
  RATING_SUBMITTED: 'rated',
  GAMEPLAY_MILESTONE: 'hit a milestone in',
};
export default function Feed() {
  const { call, user, loading } = useAuth();
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors[cursors.length - 1];
  const feed = useQuery({
    queryKey: ['feed', user?.id, cursor],
    queryFn: ({ signal }) =>
      call<ActivityPage>(`/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, {
        authenticated: true,
        signal,
      }),
    enabled: Boolean(user),
  });
  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading activity…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to see activity</h1>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page-wrap feed-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> THE LATEST FROM YOUR CIRCLE
        </div>
        <h1>
          Activity<span>.</span>
        </h1>
        <p>Reviews and shared game updates from people you follow.</p>
      </div>
      {feed.isPending ? (
        <div className="loading-page" role="status">
          Loading activity…
        </div>
      ) : feed.error ? (
        <ErrorNotice message={feed.error.message} retry={() => void feed.refetch()} />
      ) : feed.data.items.length ? (
        <>
          <div className="notification-list">
            {feed.data.items.map((item) => (
              <article className="notification-row" key={item.id}>
                <div>
                  <p>
                    <Link to={`/people/${item.user.username}`}>@{item.user.username}</Link>{' '}
                    {actions[item.kind] ?? 'shared an update about'}{' '}
                    {item.game && <Link to={`/games/${item.game.rawgId}`}>{item.game.name}</Link>}.
                  </p>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
              </article>
            ))}
          </div>
          <div className="pagination">
            <button
              className="button button-outline button-small"
              disabled={cursors.length === 1}
              onClick={() => setCursors((values) => values.slice(0, -1))}
            >
              Previous
            </button>
            <span>Page {cursors.length}</span>
            <button
              className="button button-outline button-small"
              disabled={!feed.data.nextCursor}
              onClick={() => setCursors((values) => [...values, feed.data!.nextCursor])}
            >
              Older
            </button>
          </div>
        </>
      ) : (
        <div className="empty-state library-empty">
          <h3>Your feed is quiet</h3>
          <p>Follow players to see their visible activity here.</p>
          <Link className="button button-outline button-small" to="/people">
            Find players
          </Link>
        </div>
      )}
    </div>
  );
}
