import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Search, UserRound } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import type { Profile, UserCard } from '../types';

type Connection = { user: UserCard; createdAt: string };

function PersonCard({ person }: { person: UserCard }) {
  return (
    <Link className="person-card" to={`/people/${person.username}`}>
      <span className="person-avatar">
        <UserRound size={20} />
      </span>
      <span>
        <strong>{person.displayName || person.username}</strong>
        <small>
          @{person.username} {person.isPrivate ? '· Private' : ''}
        </small>
      </span>
    </Link>
  );
}

function ProfileSettings({ profile }: { profile: Profile }) {
  const { call } = useAuth();
  const client = useQueryClient();
  const [displayName, setDisplayName] = useState(profile.displayName ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [isPrivate, setPrivate] = useState(profile.isPrivate);
  const [genres, setGenres] = useState((profile.favoriteGenres ?? []).join(', '));
  const [platforms, setPlatforms] = useState((profile.favoritePlatforms ?? []).join(', '));
  const [uploadMessage, setUploadMessage] = useState('');
  const update = useMutation({
    mutationFn: () =>
      call('/users/me', {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName || null,
          bio: bio || null,
          isPrivate,
          favoriteGenres: genres
            .split(',')
            .map((value) => value.trim().toLowerCase())
            .filter(Boolean),
          favoritePlatforms: platforms
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['profile'] }),
  });
  const upload = useMutation({
    mutationFn: async ({ field, file }: { field: 'avatar' | 'banner'; file: File }) => {
      const form = new FormData();
      form.set('image', file);
      return call(`/users/me/${field}`, { authenticated: true, method: 'POST', body: form });
    },
    onSuccess: async (_data, variables) => {
      setUploadMessage(`${variables.field === 'avatar' ? 'Avatar' : 'Banner'} updated.`);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['profile'] }),
        client.invalidateQueries({ queryKey: ['account'] }),
      ]);
    },
  });
  return (
    <form
      className="settings-form"
      id="profile-settings"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate();
      }}
    >
      <h2>Your profile</h2>
      <p>Choose what other players can see.</p>
      <label>
        Display name
        <input
          maxLength={60}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
      </label>
      <label>
        Bio
        <textarea
          maxLength={500}
          rows={3}
          value={bio}
          onChange={(event) => setBio(event.target.value)}
        />
      </label>
      <label>
        Favorite genres <span className="optional">comma separated slugs, e.g. action, rpg</span>
        <input
          value={genres}
          onChange={(event) => setGenres(event.target.value)}
          placeholder="action, rpg, indie"
        />
      </label>
      <label>
        Favorite platforms <span className="optional">comma separated</span>
        <input
          value={platforms}
          onChange={(event) => setPlatforms(event.target.value)}
          placeholder="PC, PlayStation 5, Switch"
        />
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(event) => setPrivate(event.target.checked)}
        />{' '}
        Private profile · approve new followers
      </label>
      <div className="settings-upload-row">
        <label>
          Avatar image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload.mutate({ field: 'avatar', file });
            }}
          />
        </label>
        <label>
          Banner image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload.mutate({ field: 'banner', file });
            }}
          />
        </label>
      </div>
      {uploadMessage && (
        <span className="success-text" role="status">
          {uploadMessage}
        </span>
      )}
      {upload.error && <ErrorNotice message={upload.error.message} />}
      <button type="submit" className="button button-small" disabled={update.isPending}>
        Save profile
      </button>
      {update.isSuccess && (
        <span className="success-text" role="status">
          {' '}
          Profile saved.
        </span>
      )}
      {update.error && <ErrorNotice message={update.error.message} />}
    </form>
  );
}

export default function Community() {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const people = useQuery({
    queryKey: ['people', user?.id, query],
    queryFn: ({ signal }) =>
      call<UserCard[]>(`/users?search=${encodeURIComponent(query)}`, {
        authenticated: Boolean(user),
        signal,
      }),
    enabled: !loading && query.length >= 2,
  });
  const requests = useQuery({
    queryKey: ['requests', user?.id],
    queryFn: ({ signal }) =>
      call<Connection[]>('/social/requests', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const blocks = useQuery({
    queryKey: ['blocks', user?.id],
    queryFn: ({ signal }) => call<Connection[]>('/social/blocks', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const profile = useQuery({
    queryKey: ['profile', user?.username, user?.id],
    queryFn: ({ signal }) =>
      call<Profile>(`/users/${user!.username}`, { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const respond = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'reject' }) =>
      call(`/social/requests/${id}/${action}`, { authenticated: true, method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['requests'] }),
        client.invalidateQueries({ queryKey: ['profile'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
  });
  const unblock = useMutation({
    mutationFn: (id: string) =>
      call(`/users/${id}/block`, { authenticated: true, method: 'DELETE' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['blocks'] }),
        client.invalidateQueries({ queryKey: ['people'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
  });
  return (
    <div className="page-wrap community-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> FIND YOUR PEOPLE
        </div>
        <h1>
          Players, not profiles<span>.</span>
        </h1>
        <p>Find friends and follow the people whose games you want to hear about.</p>
      </div>
      <div className="community-layout">
        <section>
          <label className="search-box community-search">
            <Search size={19} />
            <span className="sr-only">Search players</span>
            <input
              type="search"
              maxLength={30}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by username or name"
            />
          </label>
          {query.length < 2 ? (
            <div className="empty-state community-empty">
              <h3>Find a player</h3>
              <p>Enter at least two characters to search.</p>
            </div>
          ) : people.isPending ? (
            <div className="loading-page" role="status">
              Searching players…
            </div>
          ) : people.error ? (
            <ErrorNotice message={people.error.message} retry={() => void people.refetch()} />
          ) : people.data.length ? (
            <div className="people-list">
              {people.data.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </div>
          ) : (
            <div className="empty-state community-empty">
              <h3>No players found</h3>
              <p>Try another name.</p>
            </div>
          )}
        </section>
        <aside className="community-aside">
          {user ? (
            <>
              {profile.data && <ProfileSettings profile={profile.data} />}
              <section className="aside-section">
                <h2>Follow requests</h2>
                {requests.isPending ? (
                  <p>Loading…</p>
                ) : requests.error ? (
                  <ErrorNotice message={requests.error.message} />
                ) : requests.data.length ? (
                  requests.data.map(({ user: requester }) => (
                    <div className="connection-row" key={requester.id}>
                      <PersonCard person={requester} />
                      <div>
                        <button
                          className="button button-small"
                          type="button"
                          disabled={respond.isPending}
                          onClick={() => respond.mutate({ id: requester.id, action: 'accept' })}
                        >
                          Accept
                        </button>
                        <button
                          className="button button-ghost button-small"
                          type="button"
                          disabled={respond.isPending}
                          onClick={() => respond.mutate({ id: requester.id, action: 'reject' })}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No pending requests.</p>
                )}
                {respond.error && <ErrorNotice message={respond.error.message} />}
              </section>
              <section className="aside-section">
                <h2>Blocked players</h2>
                {blocks.isPending ? (
                  <p>Loading…</p>
                ) : blocks.error ? (
                  <ErrorNotice message={blocks.error.message} />
                ) : blocks.data.length ? (
                  blocks.data.map(({ user: blocked }) => (
                    <div className="connection-row" key={blocked.id}>
                      <span>@{blocked.username}</span>
                      <button
                        type="button"
                        className="button button-outline button-small"
                        disabled={unblock.isPending}
                        onClick={() => unblock.mutate(blocked.id)}
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                ) : (
                  <p>No blocked players.</p>
                )}
                {unblock.error && <ErrorNotice message={unblock.error.message} />}
              </section>
            </>
          ) : (
            <div className="notice">
              <p>Sign in to follow people and manage your profile.</p>
              <Link className="button button-small" to="/login">
                Sign in
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
