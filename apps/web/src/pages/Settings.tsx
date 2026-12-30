import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type ActiveSession = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
};
type Preferences = {
  follow: boolean;
  followRequest: boolean;
  reviewLike: boolean;
  comment: boolean;
  reply: boolean;
  mention: boolean;
  releaseAlert: boolean;
};
const preferenceLabels: { key: keyof Preferences; label: string }[] = [
  { key: 'follow', label: 'New followers' },
  { key: 'followRequest', label: 'Follow requests' },
  { key: 'reviewLike', label: 'Review likes' },
  { key: 'comment', label: 'Comments on my reviews' },
  { key: 'reply', label: 'Replies to my comments' },
  { key: 'mention', label: '@mentions' },
  { key: 'releaseAlert', label: 'Wishlist release alerts' },
];

export default function Settings() {
  const { call, user, loading, clearSession, logout } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [actionError, setActionError] = useState('');

  const sessions = useQuery({
    queryKey: ['sessions', user?.id],
    queryFn: ({ signal }) =>
      call<ActiveSession[]>('/auth/sessions', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const preferences = useQuery({
    queryKey: ['notification-preferences', user?.id],
    queryFn: ({ signal }) =>
      call<Preferences>('/notifications/preferences', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  const account = useQuery({
    queryKey: ['account', user?.id],
    queryFn: ({ signal }) =>
      call<{ hasPassword: boolean; oauthProviders: string[] }>('/auth/me', {
        authenticated: true,
        signal,
      }),
    enabled: Boolean(user),
  });
  const updatePreferences = useMutation({
    mutationFn: (changes: Partial<Preferences>) =>
      call<Preferences>('/notifications/preferences', {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: (data) => client.setQueryData(['notification-preferences', user?.id], data),
  });
  const changePassword = useMutation({
    mutationFn: () =>
      call<{ message: string }>('/auth/change-password', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({
          ...(currentPassword ? { currentPassword } : {}),
          newPassword,
        }),
      }),
    onSuccess: async (data) => {
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage(data.message);
      await client.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  const revokeSession = useMutation({
    mutationFn: (session: ActiveSession) =>
      call(`/auth/sessions/${session.id}`, { authenticated: true, method: 'DELETE' }),
    onSuccess: async (_res, session) => {
      if (session.isCurrent) {
        clearSession();
        navigate('/');
      } else {
        await client.invalidateQueries({ queryKey: ['sessions'] });
      }
    },
  });
  const deleteAccount = useMutation({
    mutationFn: () =>
      call('/auth/me', {
        authenticated: true,
        method: 'DELETE',
        body: JSON.stringify(deletePassword ? { password: deletePassword } : {}),
      }),
    onSuccess: () => {
      clearSession();
      navigate('/');
    },
  });

  function startOAuth(provider: string, mode: 'link' | 'reauth') {
    setActionError('');
    void call<{ url: string }>(`/auth/oauth/${provider}/start`, {
      authenticated: true,
      method: 'POST',
      body: JSON.stringify({ mode }),
    })
      .then((result) => {
        window.location.href = result.url;
      })
      .catch((error: Error) => setActionError(error.message));
  }

  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading settings…
      </div>
    );
  if (!user) {
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to manage account settings</h1>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const hasPassword = account.data?.hasPassword ?? user.hasPassword ?? true;
  const oauthProviders = account.data?.oauthProviders ?? user.oauthProviders ?? [];
  const linkedProvider = oauthProviders[0] ?? 'google';
  const reauthReady = params.get('reauth') === 'complete';

  return (
    <div className="page-wrap library-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> ACCOUNT &amp; SECURITY
        </div>
        <h1>
          Settings<span>.</span>
        </h1>
        <p>Manage your password, active devices, notifications, and account lifecycle.</p>
      </div>

      {params.get('linked') && (
        <p className="success-text" role="status">
          Linked {params.get('linked')} to your account.
        </p>
      )}
      {actionError && <ErrorNotice message={actionError} />}

      <section className="analytics-card" style={{ marginTop: 32 }}>
        <h2>Change password</h2>
        <p>
          {hasPassword
            ? 'Updating your password keeps this device signed in and revokes all other sessions.'
            : 'Add a password so you can also sign in with email.'}
        </p>
        <form
          className="auth-form"
          style={{ maxWidth: 420, marginTop: 18 }}
          onSubmit={(e) => {
            e.preventDefault();
            setPasswordMessage('');
            changePassword.mutate();
          }}
        >
          {hasPassword && (
            <label>
              Current password
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
          )}
          <label>
            New password (min 12 chars)
            <input
              type="password"
              required
              minLength={12}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          {changePassword.error && <ErrorNotice message={changePassword.error.message} />}
          {passwordMessage && (
            <p className="success-text" role="status">
              {passwordMessage}
            </p>
          )}
          <button type="submit" className="button button-small" disabled={changePassword.isPending}>
            {changePassword.isPending
              ? 'Updating…'
              : hasPassword
                ? 'Update password'
                : 'Set password'}
          </button>
        </form>
      </section>

      <section className="analytics-card" style={{ marginTop: 22 }}>
        <h2>Notification preferences</h2>
        <p>Choose which events create inbox notifications. In-app history always stays private.</p>
        {preferences.isPending ? (
          <p role="status">Loading preferences…</p>
        ) : preferences.error ? (
          <ErrorNotice
            message={preferences.error.message}
            retry={() => void preferences.refetch()}
          />
        ) : (
          <div className="preference-grid">
            {preferenceLabels.map((item) => (
              <label className="checkbox-label" key={item.key}>
                <input
                  type="checkbox"
                  checked={Boolean(preferences.data?.[item.key])}
                  disabled={updatePreferences.isPending}
                  onChange={(event) =>
                    updatePreferences.mutate({ [item.key]: event.target.checked })
                  }
                />
                {item.label}
              </label>
            ))}
          </div>
        )}
        {updatePreferences.error && <ErrorNotice message={updatePreferences.error.message} />}
      </section>

      <section className="analytics-card" style={{ marginTop: 22 }}>
        <h2>Connected sign-in providers</h2>
        <p>Link Google or GitHub to sign in without a password.</p>
        <div className="library-heading-actions" style={{ marginTop: 14 }}>
          {(['google', 'github'] as const).map((provider) => (
            <button
              key={provider}
              type="button"
              className="button button-outline button-small"
              onClick={() => startOAuth(provider, 'link')}
            >
              {oauthProviders.includes(provider) ? `Relink ${provider}` : `Link ${provider}`}
            </button>
          ))}
        </div>
        {oauthProviders.length > 0 && (
          <p style={{ marginTop: 10 }}>Linked: {oauthProviders.join(', ')}</p>
        )}
      </section>

      <section className="analytics-card" style={{ marginTop: 22 }}>
        <div className="reviews-heading" style={{ marginBottom: 16 }}>
          <div>
            <h2>Active sessions</h2>
            <p>Devices currently authorized to refresh your account.</p>
          </div>
          <button
            type="button"
            className="button button-outline button-small"
            onClick={() => {
              void call('/auth/logout-all', { authenticated: true, method: 'POST' })
                .then(() => {
                  clearSession();
                  navigate('/');
                })
                .catch(() => logout());
            }}
          >
            Sign out everywhere
          </button>
        </div>
        {revokeSession.error && <ErrorNotice message={revokeSession.error.message} />}
        {sessions.isPending ? (
          <div className="loading-page" role="status">
            Loading sessions…
          </div>
        ) : sessions.error ? (
          <ErrorNotice message={sessions.error.message} retry={() => void sessions.refetch()} />
        ) : (
          <div className="notification-list" style={{ marginTop: 0 }}>
            {(sessions.data ?? []).map((session) => (
              <div className="notification-row" key={session.id}>
                <div>
                  <p>
                    <strong>{session.userAgent || 'Unknown browser'}</strong>{' '}
                    {session.isCurrent ? '· This device' : ''}
                  </p>
                  <span>
                    Created {new Date(session.createdAt).toLocaleString()} · Expires{' '}
                    {new Date(session.expiresAt).toLocaleDateString()}
                  </span>
                </div>
                <button
                  type="button"
                  className="button button-outline button-small"
                  disabled={revokeSession.isPending}
                  onClick={() => revokeSession.mutate(session)}
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="analytics-card" style={{ marginTop: 22, borderColor: '#a15951' }}>
        <h2>Delete account</h2>
        <p>
          Permanently removes your profile, library, sessions, reviews, collections, and follows.
          This cannot be undone.
        </p>
        {hasPassword ? (
          <form
            className="auth-form"
            style={{ maxWidth: 420, marginTop: 18 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (window.confirm('Permanently delete your GameLog account and all your data?'))
                deleteAccount.mutate();
            }}
          >
            <label>
              Confirm with your password
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            {deleteAccount.error && <ErrorNotice message={deleteAccount.error.message} />}
            <button
              type="submit"
              className="button button-outline button-small danger-button"
              disabled={deleteAccount.isPending}
            >
              {deleteAccount.isPending ? 'Deleting…' : 'Delete my account'}
            </button>
          </form>
        ) : (
          <div className="auth-form" style={{ maxWidth: 480, marginTop: 18 }}>
            <p>
              This account signs in with {oauthProviders.join(' or ') || 'an external provider'}. To
              delete it, verify with that provider first.
            </p>
            {!reauthReady ? (
              <button
                type="button"
                className="button button-outline button-small"
                onClick={() => startOAuth(linkedProvider, 'reauth')}
              >
                Verify with {linkedProvider}
              </button>
            ) : (
              <>
                <p className="success-text" role="status">
                  Identity verified. You can now delete this account.
                </p>
                <button
                  type="button"
                  className="button button-outline button-small danger-button"
                  disabled={deleteAccount.isPending}
                  onClick={() => {
                    if (
                      window.confirm('Permanently delete your GameLog account and all your data?')
                    )
                      deleteAccount.mutate();
                  }}
                >
                  {deleteAccount.isPending ? 'Deleting…' : 'Delete my account'}
                </button>
              </>
            )}
            {deleteAccount.error && <ErrorNotice message={deleteAccount.error.message} />}
          </div>
        )}
      </section>
    </div>
  );
}
