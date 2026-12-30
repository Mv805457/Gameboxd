import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type ActiveSession = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
};

export default function Settings() {
  const { call, user, loading, clearSession, logout } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const sessions = useQuery({
    queryKey: ['sessions', user?.id],
    queryFn: ({ signal }) =>
      call<ActiveSession[]>('/auth/sessions', { authenticated: true, signal }),
    enabled: Boolean(user),
  });

  const changePassword = useMutation({
    mutationFn: () =>
      call<{ message: string }>('/auth/change-password', {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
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
        body: JSON.stringify({ password: deletePassword }),
      }),
    onSuccess: () => {
      clearSession();
      navigate('/');
    },
  });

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

  return (
    <div className="page-wrap library-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> ACCOUNT &amp; SECURITY
        </div>
        <h1>
          Settings<span>.</span>
        </h1>
        <p>Manage your password, active devices, and account lifecycle.</p>
      </div>

      <section className="analytics-card" style={{ marginTop: 32 }}>
        <h2>Change password</h2>
        <p>Updating your password keeps this device signed in and revokes all other sessions.</p>
        <form
          className="auth-form"
          style={{ maxWidth: 420, marginTop: 18 }}
          onSubmit={(e) => {
            e.preventDefault();
            setPasswordMessage('');
            changePassword.mutate();
          }}
        >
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
            {changePassword.isPending ? 'Updating…' : 'Update password'}
          </button>
        </form>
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
            {sessions.data.map((session) => (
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
      </section>
    </div>
  );
}
