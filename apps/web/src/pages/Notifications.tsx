import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import type { NotificationPage } from '../types';

const descriptions: Record<string, string> = {
  FOLLOW: 'started following you.',
  FOLLOW_REQUEST: 'requested to follow you.',
  FOLLOW_ACCEPTED: 'accepted your follow request.',
  REVIEW_LIKE: 'found your review helpful.',
  COMMENT: 'commented on your review.',
  REPLY: 'replied to your comment.',
  MENTION: 'mentioned you.',
  RELEASE_ALERT: 'is releasing soon from your wishlist.',
};
export default function Notifications() {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors[cursors.length - 1];
  const inbox = useQuery({
    queryKey: ['notifications', user?.id, cursor],
    queryFn: ({ signal }) =>
      call<NotificationPage>(
        `/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
        { authenticated: true, signal },
      ),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });
  const mark = useMutation({
    mutationFn: (id: string | null) =>
      call(id ? `/notifications/${id}/read` : '/notifications/read-all', {
        authenticated: true,
        method: id ? 'PATCH' : 'POST',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading inbox…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to view your inbox</h1>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page-wrap notifications-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> YOUR INBOX
        </div>
        <div className="page-heading-line">
          <div>
            <h1>
              Notifications<span>.</span>
            </h1>
            <p>Updates from the people you play alongside.</p>
          </div>
          <button
            type="button"
            className="button button-outline button-small"
            disabled={mark.isPending || !inbox.data?.unreadCount}
            onClick={() => mark.mutate(null)}
          >
            Mark all as read
          </button>
        </div>
      </div>
      {mark.error && <ErrorNotice message={mark.error.message} />}
      {inbox.isPending ? (
        <div className="loading-page" role="status">
          Loading notifications…
        </div>
      ) : inbox.error ? (
        <ErrorNotice message={inbox.error.message} retry={() => void inbox.refetch()} />
      ) : inbox.data.items.length ? (
        <>
          <div className="notification-list">
            {inbox.data.items.map((item) => (
              <article className={`notification-row ${item.readAt ? '' : 'unread'}`} key={item.id}>
                <div>
                  <p>
                    {item.kind === 'RELEASE_ALERT' ? (
                      <>
                        Wishlist alert: <strong>{String(item.data?.name ?? 'A game')}</strong>{' '}
                        releases {String(item.data?.releasedAt ?? 'soon')}.{' '}
                        {item.data?.rawgId ? (
                          <Link to={`/games/${String(item.data.rawgId)}`}>View game</Link>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {item.actor ? (
                          <Link to={`/people/${item.actor.username}`}>@{item.actor.username}</Link>
                        ) : (
                          'A player'
                        )}{' '}
                        {descriptions[item.kind] ?? 'sent an update.'}
                      </>
                    )}
                  </p>
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
                {!item.readAt && (
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    disabled={mark.isPending}
                    onClick={() => mark.mutate(item.id)}
                  >
                    Mark read
                  </button>
                )}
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
              disabled={!inbox.data.nextCursor}
              onClick={() => setCursors((values) => [...values, inbox.data!.nextCursor])}
            >
              Older
            </button>
          </div>
        </>
      ) : (
        <div className="empty-state library-empty">
          <h3>Nothing new yet</h3>
          <p>Your notifications will appear here.</p>
        </div>
      )}
    </div>
  );
}
