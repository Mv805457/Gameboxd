import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import type { Summary } from '../types';

type Activity = {
  from: string;
  to: string;
  timeZone: string;
  daily: { day: string; minutes: number; sessions: number }[];
  monthly: { month: string; minutes: number }[];
  totalMinutes: number;
  sessions: number;
  longestStreak: number;
  ratingDistribution: { ratingHalf: number; count: number }[];
};
function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function daysInRange(from: string, to: string) {
  const result: string[] = [];
  const current = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (current <= end && result.length < 1096) {
    result.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return result;
}
function hours(minutes: number) {
  return `${(minutes / 60).toFixed(1)}h`;
}

export default function Analytics() {
  const { call, download, user, loading } = useAuth();
  const now = new Date();
  const [from, setFrom] = useState(`${now.getFullYear()}-01-01`);
  const [to, setTo] = useState(localDate(now));
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const params = new URLSearchParams({ from, to, timeZone });
  const activity = useQuery({
    queryKey: ['activity', user?.id, from, to, timeZone],
    queryFn: ({ signal }) =>
      call<Activity>(`/analytics/activity?${params}`, { authenticated: true, signal }),
    enabled: Boolean(user && from && to),
  });
  const summary = useQuery({
    queryKey: ['summary', user?.id],
    queryFn: ({ signal }) => call<Summary>('/analytics/summary', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  async function exportData(format: 'json' | 'csv') {
    setExportError('');
    setExporting(true);
    try {
      await download(
        format === 'json' ? '/analytics/export.json' : '/analytics/library.csv',
        format === 'json' ? 'gamelog-export.json' : 'gamelog-library.csv',
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }
  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading insights…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to see your insights</h1>
          <p>Your dashboard is calculated from your own library and sessions.</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  const daily = new Map(activity.data?.daily.map((day) => [day.day, day.minutes]) ?? []);
  const maxDaily = Math.max(1, ...daily.values());
  const days = from && to ? daysInRange(from, to) : [];
  return (
    <div className="page-wrap analytics-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> YOUR PLAY HISTORY
        </div>
        <div className="page-heading-line">
          <div>
            <h1>
              Your insights<span>.</span>
            </h1>
            <p>A closer look at the time you’ve spent playing.</p>
          </div>
          <div className="library-heading-actions">
            <button
              className="button button-outline button-small"
              disabled={exporting}
              onClick={() => void exportData('csv')}
            >
              Export CSV
            </button>
            <button
              className="button button-outline button-small"
              disabled={exporting}
              onClick={() => void exportData('json')}
            >
              Export JSON
            </button>
          </div>
        </div>
      </div>
      {exportError && <ErrorNotice message={exportError} />}
      <div className="analytics-filters">
        <label>
          From
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <span>Calendar days in {timeZone}</span>
      </div>
      {summary.data && (
        <div className="stats-strip">
          <div>
            <span>GAMES PLAYED</span>
            <strong>{summary.data.played}</strong>
          </div>
          <div>
            <span>COMPLETED</span>
            <strong>{summary.data.completed}</strong>
          </div>
          <div>
            <span>DROPPED</span>
            <strong>{summary.data.dropped ?? 0}</strong>
          </div>
          <div>
            <span>COMPLETION RATE</span>
            <strong>{summary.data.completionPercentage}%</strong>
          </div>
        </div>
      )}
      {summary.data && (
        <div className="stats-strip">
          <div>
            <span>BACKLOG</span>
            <strong>{summary.data.backlog ?? 0}</strong>
          </div>
          <div>
            <span>TOTAL PLAYTIME</span>
            <strong>{hours(summary.data.totalMinutes)}</strong>
          </div>
          <div>
            <span>AVERAGE RATING</span>
            <strong>{summary.data.averageRating?.toFixed(1) ?? '—'}</strong>
          </div>
          <div>
            <span>REVIEWS WRITTEN</span>
            <strong>{summary.data.reviewActivity?.reviews ?? 0}</strong>
          </div>
        </div>
      )}
      {!from || !to ? (
        <div className="notice">Choose both dates to see your activity.</div>
      ) : activity.isPending ? (
        <div className="loading-page" role="status">
          Calculating activity…
        </div>
      ) : activity.error ? (
        <ErrorNotice message={activity.error.message} retry={() => void activity.refetch()} />
      ) : (
        <>
          <div className="stats-strip">
            <div>
              <span>TIME IN RANGE</span>
              <strong>{hours(activity.data.totalMinutes)}</strong>
            </div>
            <div>
              <span>SESSIONS</span>
              <strong>{activity.data.sessions}</strong>
            </div>
            <div>
              <span>LONGEST STREAK IN RANGE</span>
              <strong>{activity.data.longestStreak} days</strong>
            </div>
            <div>
              <span>SESSIONS LOGGED ALL TIME</span>
              <strong>See exports</strong>
            </div>
          </div>
          <div className="analytics-grid">
            <section className="analytics-card">
              <h2>Monthly hours</h2>
              <p>Time recorded in the selected date range.</p>
              {activity.data.monthly.length ? (
                <>
                  <div
                    className="chart-wrap"
                    role="img"
                    aria-label="Bar chart of monthly gaming hours; the exact values are listed below."
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activity.data.monthly.map((item) => ({
                          month: item.month,
                          hours: Number((item.minutes / 60).toFixed(2)),
                        }))}
                        accessibilityLayer
                      >
                        <CartesianGrid stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                        <YAxis tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="hours" fill="#a9cf5c" name="Hours" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activity.data.monthly.map((item) => (
                        <tr key={item.month}>
                          <td>{item.month}</td>
                          <td>{(item.minutes / 60).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <p>No sessions in this range yet.</p>
              )}
            </section>
            <section className="analytics-card">
              <h2>Personal ratings</h2>
              <p>All-time library ratings, from 0.5 to 5 stars.</p>
              {activity.data.ratingDistribution.length ? (
                <ul className="rating-list">
                  {[...activity.data.ratingDistribution]
                    .sort((a, b) => b.ratingHalf - a.ratingHalf)
                    .map((row) => (
                      <li key={row.ratingHalf}>
                        <span>{(row.ratingHalf / 2).toFixed(1)} / 5</span>
                        <strong>{row.count}</strong>
                      </li>
                    ))}
                </ul>
              ) : (
                <p>Rate games to build your distribution.</p>
              )}
            </section>
            <section className="analytics-card">
              <h2>Activity heatmap</h2>
              <p>Minutes played per day in the selected range.</p>
              <div className="heatmap" role="list" aria-label="Daily gaming activity heatmap">
                {days.map((day) => {
                  const minutes = daily.get(day) ?? 0;
                  return (
                    <span
                      key={day}
                      role="listitem"
                      title={`${day}: ${minutes} minutes`}
                      aria-label={`${day}: ${minutes} minutes`}
                      style={{
                        display: 'inline-block',
                        width: 12,
                        height: 12,
                        margin: 2,
                        borderRadius: 2,
                        background: minutes
                          ? `rgba(169, 207, 92, ${Math.min(1, 0.25 + (minutes / maxDaily) * 0.75)})`
                          : 'var(--border)',
                      }}
                    />
                  );
                })}
              </div>
            </section>
            <section className="analytics-card">
              <h2>Favorite genres</h2>
              <p>Genres across the games in your library.</p>
              {summary.data?.favoriteGenres?.length ? (
                <ul className="rating-list">
                  {summary.data.favoriteGenres.map((row) => (
                    <li key={row.name}>
                      <span>{row.name}</span>
                      <strong>{row.count}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Add games from the catalogue to see your genre mix.</p>
              )}
            </section>
            <section className="analytics-card">
              <h2>Most played platforms</h2>
              <p>From platform tags on logged sessions.</p>
              {summary.data?.topPlatforms?.length ? (
                <ul className="rating-list">
                  {summary.data.topPlatforms.map((row) => (
                    <li key={row.platform}>
                      <span>{row.platform}</span>
                      <strong>{hours(row.minutes)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Log sessions with a platform to see this breakdown.</p>
              )}
            </section>
            <section className="analytics-card">
              <h2>Most played games</h2>
              <p>Games with the most logged minutes.</p>
              {summary.data?.mostPlayedGames?.length ? (
                <ul className="rating-list">
                  {summary.data.mostPlayedGames.map((row) => (
                    <li key={row.name}>
                      <span>
                        {row.rawgId ? (
                          <Link to={`/games/${row.rawgId}`}>{row.name}</Link>
                        ) : (
                          row.name
                        )}
                      </span>
                      <strong>{hours(row.minutes)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Log a play session to see your top games.</p>
              )}
            </section>
            <section className="analytics-card">
              <h2>Review activity</h2>
              <p>What your reviews have received.</p>
              <ul className="rating-list">
                <li>
                  <span>Reviews written</span>
                  <strong>{summary.data?.reviewActivity?.reviews ?? 0}</strong>
                </li>
                <li>
                  <span>Helpful votes received</span>
                  <strong>{summary.data?.reviewActivity?.likesReceived ?? 0}</strong>
                </li>
                <li>
                  <span>Comments received</span>
                  <strong>{summary.data?.reviewActivity?.commentsReceived ?? 0}</strong>
                </li>
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
