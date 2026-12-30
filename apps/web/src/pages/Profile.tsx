import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, LockKeyhole, UserRound } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import type { Profile } from '../types';
import { ReportButton } from '../ReportButton';

export default function ProfilePage() {
  const { username } = useParams();
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery({
    queryKey: ['profile', username, user?.id],
    queryFn: ({ signal }) =>
      call<Profile>(`/users/${encodeURIComponent(username ?? '')}`, {
        authenticated: Boolean(user),
        signal,
      }),
    enabled: !loading,
  });
  const collections = useQuery({
    queryKey: ['user-collections', username, user?.id],
    queryFn: ({ signal }) =>
      call<{ id: string; name: string; visibility: string; _count: { games: number } }[]>(
        `/users/${encodeURIComponent(username ?? '')}/collections`,
        { authenticated: Boolean(user), signal },
      ),
    enabled: Boolean(!loading && profile.data?.canView),
  });
  const follow = useMutation({
    mutationFn: (remove: boolean) =>
      call(`/users/${profile.data!.id}/follow`, {
        authenticated: true,
        method: remove ? 'DELETE' : 'PUT',
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['profile'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
  });
  const block = useMutation({
    mutationFn: () =>
      call(`/users/${profile.data!.id}/block`, { authenticated: true, method: 'PUT' }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['people'] }),
        client.invalidateQueries({ queryKey: ['blocks'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      navigate('/people');
    },
  });
  const mute = useMutation({
    mutationFn: (muted: boolean) =>
      call(`/users/${profile.data!.id}/mute`, {
        authenticated: true,
        method: muted ? 'DELETE' : 'PUT',
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['profile'] }),
        client.invalidateQueries({ queryKey: ['mutes'] }),
        client.invalidateQueries({ queryKey: ['feed'] }),
      ]),
  });
  if (profile.isPending)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading profile…
      </div>
    );
  if (profile.error)
    return (
      <div className="page-wrap page-space">
        <ErrorNotice message={profile.error.message} retry={() => void profile.refetch()} />
      </div>
    );
  const person = profile.data;
  const own = user?.id === person.id;
  return (
    <div className="page-wrap profile-page">
      <Link className="back-link" to="/people">
        <ArrowLeft size={16} /> Back to players
      </Link>
      <div className="profile-card">
        {person.bannerUrl && (
          <div className="profile-banner">
            <img src={person.bannerUrl} alt="Profile banner" />
          </div>
        )}
        <div className="profile-card-top">
          <span className="profile-avatar">
            {person.avatarUrl ? (
              <img src={person.avatarUrl} alt={`${person.username} avatar`} />
            ) : (
              <UserRound size={35} />
            )}
          </span>
          <div className="profile-identity">
            <h1>
              {person.displayName || person.username}
              <span>.</span>
            </h1>
            <p>
              @{person.username} {person.isPrivate ? '· Private profile' : ''}
              {person.isMutual ? ' · Mutual follow' : ''}
            </p>
          </div>
          <div className="profile-actions">
            {own ? (
              <>
                <Link className="button button-outline button-small" to="/people#profile-settings">
                  Edit profile
                </Link>
                <Link className="button button-ghost button-small" to="/settings">
                  Security
                </Link>
              </>
            ) : user ? (
              <>
                <button
                  type="button"
                  className="button button-small"
                  disabled={follow.isPending}
                  onClick={() => follow.mutate(Boolean(person.followStatus))}
                >
                  {person.followStatus === 'ACCEPTED'
                    ? 'Following'
                    : person.followStatus === 'PENDING'
                      ? 'Requested'
                      : person.isPrivate
                        ? 'Request to follow'
                        : 'Follow'}
                </button>
                <button
                  type="button"
                  className="button button-ghost button-small"
                  disabled={block.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Block @${person.username}? This removes follows in both directions.`,
                      )
                    )
                      block.mutate();
                  }}
                >
                  Block
                </button>
                <button
                  type="button"
                  className="button button-ghost button-small"
                  disabled={mute.isPending}
                  aria-pressed={Boolean(person.isMuted)}
                  onClick={() => mute.mutate(Boolean(person.isMuted))}
                >
                  {person.isMuted ? 'Unmute' : 'Mute'}
                </button>
                <ReportButton targetType="USER" targetId={person.id} />
              </>
            ) : (
              <Link className="button button-small" to="/login">
                Sign in to follow
              </Link>
            )}
          </div>
        </div>
        {follow.error && <ErrorNotice message={follow.error.message} />}
        {block.error && <ErrorNotice message={block.error.message} />}
        {mute.error && <ErrorNotice message={mute.error.message} />}
        {person.isMuted && (
          <p className="private-notice">
            You muted this player. Their activity is hidden from your feed.
          </p>
        )}
        {person.canView ? (
          <>
            <p className="profile-bio">{person.bio || 'No bio yet.'}</p>
            {((person.favoriteGenres?.length ?? 0) > 0 ||
              (person.favoritePlatforms?.length ?? 0) > 0) && (
              <div className="profile-favorites">
                {person.favoriteGenres?.map((genre) => (
                  <span className="tag" key={`genre-${genre}`}>
                    {genre}
                  </span>
                ))}
                {person.favoritePlatforms?.map((platform) => (
                  <span className="tag" key={`platform-${platform}`}>
                    {platform}
                  </span>
                ))}
              </div>
            )}
            <div className="profile-counts">
              <span>
                <strong>{person.followers ?? 0}</strong> followers
              </span>
              <span>
                <strong>{person.following ?? 0}</strong> following
              </span>
            </div>
            {collections.data && collections.data.length > 0 && (
              <div className="aside-section">
                <h2 style={{ fontSize: 17, marginBottom: 12 }}>Collections</h2>
                <div className="tag-row">
                  {collections.data.map((col) => (
                    <Link className="tag" key={col.id} to={`/collections/${col.id}`}>
                      {col.name} ({col._count.games})
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="private-notice">
            <LockKeyhole size={18} />
            <span>This profile is private. Follow requests must be accepted to view it.</span>
          </div>
        )}
      </div>
    </div>
  );
}
