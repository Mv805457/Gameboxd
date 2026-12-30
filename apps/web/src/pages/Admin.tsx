import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type Overview = { users: number; games: number; reviews: number };
type Report = {
  id: string;
  targetType: 'USER' | 'REVIEW' | 'COMMENT';
  targetId: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
  reporter: { username: string } | null;
  resolvedBy: { username: string } | null;
};
type AdminUser = {
  id: string;
  username: string;
  email: string;
  role: string;
  suspendedAt: string | null;
  createdAt: string;
};
type AuditEntry = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: { username: string } | null;
};

export default function Admin() {
  const { call, user, loading } = useAuth();
  const client = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const isMod = isAdmin || user?.role === 'MODERATOR';
  const [tab, setTab] = useState<'reports' | 'users' | 'audit'>('reports');
  const [reportStatus, setReportStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const [userSearch, setUserSearch] = useState('');
  const [suspendReasons, setSuspendReasons] = useState<Record<string, string>>({});

  const overview = useQuery({
    queryKey: ['admin-overview', user?.id],
    queryFn: ({ signal }) => call<Overview>('/admin/overview', { authenticated: true, signal }),
    enabled: Boolean(isAdmin),
  });
  const reports = useQuery({
    queryKey: ['admin-reports', reportStatus, user?.id],
    queryFn: ({ signal }) =>
      call<Report[]>(`/admin/reports?status=${reportStatus}`, { authenticated: true, signal }),
    enabled: Boolean(isMod && tab === 'reports'),
  });
  const users = useQuery({
    queryKey: ['admin-users', userSearch, user?.id],
    queryFn: ({ signal }) =>
      call<AdminUser[]>(
        `/admin/users${userSearch.trim() ? `?search=${encodeURIComponent(userSearch.trim())}` : ''}`,
        { authenticated: true, signal },
      ),
    enabled: Boolean(isAdmin && tab === 'users'),
  });
  const audit = useQuery({
    queryKey: ['admin-audit', user?.id],
    queryFn: ({ signal }) => call<AuditEntry[]>('/admin/audit', { authenticated: true, signal }),
    enabled: Boolean(isAdmin && tab === 'audit'),
  });

  const decideReport = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'RESOLVED' | 'DISMISSED' }) =>
      call(`/admin/reports/${id}`, {
        authenticated: true,
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['admin-reports'] }),
        client.invalidateQueries({ queryKey: ['admin-audit'] }),
      ]),
  });
  const removeContent = useMutation({
    mutationFn: ({ type, id }: { type: 'REVIEW' | 'COMMENT'; id: string }) =>
      call(`/admin/${type === 'REVIEW' ? 'reviews' : 'comments'}/${id}`, {
        authenticated: true,
        method: 'DELETE',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-audit'] }),
  });
  const suspendUser = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      call(`/admin/users/${id}/suspend`, {
        authenticated: true,
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['admin-users'] }),
        client.invalidateQueries({ queryKey: ['admin-audit'] }),
      ]),
  });
  const restoreUser = useMutation({
    mutationFn: (id: string) =>
      call(`/admin/users/${id}/restore`, { authenticated: true, method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['admin-users'] }),
        client.invalidateQueries({ queryKey: ['admin-audit'] }),
      ]),
  });

  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading moderation console…
      </div>
    );
  if (!user || !isMod) {
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Restricted area</h1>
          <p>Only moderators and administrators can access this console.</p>
          <Link className="button button-outline" to="/">
            Return home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrap library-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> <ShieldCheck size={14} /> MODERATION &amp;
          ADMINISTRATION
        </div>
        <h1>
          Admin console<span>.</span>
        </h1>
        <p>Review reports, manage accounts, and inspect recorded administrative actions.</p>
      </div>

      {isAdmin && overview.data && (
        <div className="stats-strip" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div>
            <span>TOTAL USERS</span>
            <strong>{overview.data.users}</strong>
          </div>
          <div>
            <span>CATALOGUED GAMES</span>
            <strong>{overview.data.games}</strong>
          </div>
          <div>
            <span>PUBLISHED REVIEWS</span>
            <strong>{overview.data.reviews}</strong>
          </div>
        </div>
      )}

      <div className="catalogue-bar">
        <div className="tabs" role="tablist" aria-label="Administration sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'reports'}
            className={tab === 'reports' ? 'active' : ''}
            onClick={() => setTab('reports')}
          >
            Reports
          </button>
          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'users'}
              className={tab === 'users' ? 'active' : ''}
              onClick={() => setTab('users')}
            >
              Users
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'audit'}
              className={tab === 'audit' ? 'active' : ''}
              onClick={() => setTab('audit')}
            >
              Audit log
            </button>
          )}
        </div>
      </div>

      {tab === 'reports' && (
        <section>
          <div className="library-toolbar">
            <div>
              <h2>Report queue</h2>
              <p>Resolve or dismiss open reports filed by players.</p>
            </div>
            <label>
              <span className="sr-only">Filter by report status</span>
              <select
                value={reportStatus}
                onChange={(e) =>
                  setReportStatus(e.target.value as 'OPEN' | 'RESOLVED' | 'DISMISSED')
                }
              >
                <option value="OPEN">Open</option>
                <option value="RESOLVED">Resolved</option>
                <option value="DISMISSED">Dismissed</option>
              </select>
            </label>
          </div>
          {decideReport.error && <ErrorNotice message={decideReport.error.message} />}
          {removeContent.error && <ErrorNotice message={removeContent.error.message} />}
          {reports.isPending ? (
            <div className="loading-page" role="status">
              Loading reports…
            </div>
          ) : reports.error ? (
            <ErrorNotice message={reports.error.message} retry={() => void reports.refetch()} />
          ) : reports.data.length ? (
            <div className="notification-list">
              {reports.data.map((report) => (
                <article className="notification-row" key={report.id}>
                  <div>
                    <p>
                      <strong>{report.targetType}</strong> · Target ID:{' '}
                      <code>{report.targetId}</code>
                    </p>
                    <p>{report.reason}</p>
                    <span>
                      Reported by{' '}
                      {report.reporter ? `@${report.reporter.username}` : 'deleted user'} on{' '}
                      {new Date(report.createdAt).toLocaleString()}
                      {report.resolvedBy ? ` · Handled by @${report.resolvedBy.username}` : ''}
                    </span>
                  </div>
                  {report.status === 'OPEN' && (
                    <div className="library-controls">
                      {(report.targetType === 'REVIEW' || report.targetType === 'COMMENT') && (
                        <button
                          type="button"
                          className="button button-ghost button-small danger-button"
                          disabled={removeContent.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete this ${report.targetType.toLowerCase()}?`))
                              removeContent.mutate({
                                type: report.targetType as 'REVIEW' | 'COMMENT',
                                id: report.targetId,
                              });
                          }}
                        >
                          Remove content
                        </button>
                      )}
                      <button
                        type="button"
                        className="button button-outline button-small"
                        disabled={decideReport.isPending}
                        onClick={() => decideReport.mutate({ id: report.id, status: 'DISMISSED' })}
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        className="button button-small"
                        disabled={decideReport.isPending}
                        onClick={() => decideReport.mutate({ id: report.id, status: 'RESOLVED' })}
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state library-empty">
              <h3>No {reportStatus.toLowerCase()} reports</h3>
              <p>The queue is clear.</p>
            </div>
          )}
        </section>
      )}

      {tab === 'users' && isAdmin && (
        <section>
          <div className="library-toolbar">
            <div>
              <h2>User directory</h2>
              <p>Search accounts and suspend or restore access.</p>
            </div>
            <label className="search-box compact">
              <span className="sr-only">Search users</span>
              <input
                type="search"
                placeholder="Search username or email"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </label>
          </div>
          {suspendUser.error && <ErrorNotice message={suspendUser.error.message} />}
          {restoreUser.error && <ErrorNotice message={restoreUser.error.message} />}
          {users.isPending ? (
            <div className="loading-page" role="status">
              Loading users…
            </div>
          ) : users.error ? (
            <ErrorNotice message={users.error.message} retry={() => void users.refetch()} />
          ) : (
            <div className="notification-list">
              {users.data.map((account) => (
                <article className="notification-row" key={account.id}>
                  <div>
                    <p>
                      <Link to={`/people/${account.username}`}>@{account.username}</Link> ·{' '}
                      {account.email} · <strong>{account.role}</strong>
                      {account.suspendedAt ? ' · SUSPENDED' : ''}
                    </p>
                    <span>Joined {new Date(account.createdAt).toLocaleDateString()}</span>
                  </div>
                  {account.role !== 'ADMIN' && (
                    <div className="library-controls">
                      {account.suspendedAt ? (
                        <button
                          type="button"
                          className="button button-outline button-small"
                          disabled={restoreUser.isPending}
                          onClick={() => restoreUser.mutate(account.id)}
                        >
                          Restore
                        </button>
                      ) : (
                        <>
                          <input
                            type="text"
                            placeholder="Reason (min 10 chars)"
                            value={suspendReasons[account.id] ?? ''}
                            onChange={(e) =>
                              setSuspendReasons((prev) => ({
                                ...prev,
                                [account.id]: e.target.value,
                              }))
                            }
                            style={{
                              background: 'var(--surface)',
                              border: '1px solid var(--border)',
                              color: 'var(--text)',
                              borderRadius: 5,
                              padding: '7px 10px',
                              fontSize: 13,
                            }}
                          />
                          <button
                            type="button"
                            className="button button-outline button-small danger-button"
                            disabled={
                              suspendUser.isPending ||
                              (suspendReasons[account.id] ?? '').trim().length < 10
                            }
                            onClick={() =>
                              suspendUser.mutate({
                                id: account.id,
                                reason: suspendReasons[account.id]!.trim(),
                              })
                            }
                          >
                            Suspend
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'audit' && isAdmin && (
        <section>
          <div className="library-toolbar">
            <div>
              <h2>Audit log</h2>
              <p>Immutable record of sensitive moderation and admin actions.</p>
            </div>
          </div>
          {audit.isPending ? (
            <div className="loading-page" role="status">
              Loading audit entries…
            </div>
          ) : audit.error ? (
            <ErrorNotice message={audit.error.message} retry={() => void audit.refetch()} />
          ) : audit.data.length ? (
            <div className="analytics-card" style={{ marginTop: 20, overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.map((entry) => (
                    <tr key={entry.id}>
                      <td>{new Date(entry.createdAt).toLocaleString()}</td>
                      <td>{entry.actor ? `@${entry.actor.username}` : 'system'}</td>
                      <td>
                        <strong>{entry.action}</strong>
                      </td>
                      <td>
                        {entry.targetType}: <code>{entry.targetId}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state library-empty">
              <h3>No audit entries yet</h3>
              <p>Administrative actions will appear here.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
