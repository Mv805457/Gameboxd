import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';
import type { Summary } from '../types';

type Activity = { from: string; to: string; timeZone: string; daily: { day: string; minutes: number; sessions: number }[]; monthly: { month: string; minutes: number }[]; totalMinutes: number; sessions: number; longestStreak: number; ratingDistribution: { ratingHalf: number; count: number }[] };
function localDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function daysInRange(from: string, to: string) {
  const result: string[] = [];
  const current = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (current <= end && result.length < 1096) { result.push(current.toISOString().slice(0, 10)); current.setUTCDate(current.getUTCDate() + 1); }
  return result;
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
  const activity = useQuery({ queryKey: ['activity', user?.id, from, to, timeZone], queryFn: ({ signal }) => call<Activity>(`/analytics/activity?${params}`, { authenticated: true, signal }), enabled: Boolean(user && from && to) });
  const summary = useQuery({ queryKey: ['summary', user?.id], queryFn: ({ signal }) => call<Summary>('/analytics/summary', { authenticated: true, signal }), enabled: Boolean(user) });
  async function exportData(format: 'json' | 'csv') {
    setExportError(''); setExporting(true);
    try { await download(format === 'json' ? '/analytics/export.json' : '/analytics/library.csv', format === 'json' ? 'gamelog-export.json' : 'gamelog-library.csv'); }
    catch (error) { setExportError(error instanceof Error ? error.message : 'Export failed.'); }
    finally { setExporting(false); }
  }
  if (loading) return <div className="page-wrap loading-page" role="status">Loading insights…</div>;
  if (!user) return <div className="page-wrap page-space"><div className="empty-state"><h1>Sign in to see your insights</h1><p>Your dashboard is calculated from your own library and sessions.</p><Link className="button" to="/login">Sign in</Link></div></div>;
  const daily = new Map(activity.data?.daily.map((day) => [day.day, day.minutes]) ?? []);
  return <div className="page-wrap analytics-page"><div className="page-heading"><div className="eyebrow"><span className="eyebrow-line" /> YOUR PLAY HISTORY</div><div className="page-heading-line"><div><h1>Your insights<span>.</span></h1><p>A closer look at the time you’ve spent playing.</p></div><div className="library-heading-actions"><button className="button button-outline button-small" disabled={exporting} onClick={() => void exportData('csv')}>Export CSV</button><button className="button button-outline button-small" disabled={exporting} onClick={() => void exportData('json')}>Export JSON</button></div></div></div>{exportError && <ErrorNotice message={exportError} />}
    <div className="analytics-filters"><label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><span>Calendar days in {timeZone}</span></div>
    {!from || !to ? <div className="notice">Choose both dates to see your activity.</div> : activity.isPending ? <div className="loading-page" role="status">Calculating activity…</div> : activity.error ? <ErrorNotice message={activity.error.message} retry={() => void activity.refetch()} /> : <><div className="stats-strip"><div><span>TIME IN RANGE</span><strong>{(activity.data.totalMinutes / 60).toFixed(1)}h</strong></div><div><span>SESSIONS</span><strong>{activity.data.sessions}</strong></div><div><span>LONGEST STREAK IN RANGE</span><strong>{activity.data.longestStreak} days</strong></div><div><span>AVERAGE RATING · ALL TIME</span><strong>{summary.data?.averageRating?.toFixed(1) ?? '—'}</strong></div></div><div className="analytics-grid"><section className="analytics-card"><h2>Monthly hours</h2><p>Time recorded in the selected date range.</p>{activity.data.monthly.length ? <><div className="chart-wrap" role="img" aria-label="Bar chart of monthly gaming hours; the exact values are listed below."><ResponsiveContainer width="100%" height="100%"><BarChart data={activity.data.monthly.map((item) => ({ month: item.month, hours: Number((item.minutes / 60).toFixed(2)) }))} accessibilityLayer><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="month" tick={{ fill: 'var(--muted)', fontSize: 12 }} /><YAxis tick={{ fill: 'var(--muted)', fontSize: 12 }} /><Tooltip /><Bar dataKey="hours" fill="#a9cf5c" name="Hours" /></BarChart></ResponsiveContainer></div><table><thead><tr><th>Month</th><th>Hours</th></tr></thead><tbody>{activity.data.monthly.map((item) => <tr key={item.month}><td>{item.month}</td><td>{(item.minutes / 60).toFixed(2)}</td></tr>)}</tbody></table></> : <p>No sessions in this range yet.</p>}</section><section className="analytics-card"><h2>Personal ratings</h2><p>All-time library ratings, from 0.5 to 5 stars.</p>{activity.data.ratingDistribution.length ? <ul className="rating-list">{[...activity.data.ratingDistribution].sort((a, b) => b.ratingHalf - a.ratingHalf).map((rating) => <li key={rating.ratingHalf}><span>{(rating.ratingHalf / 2).toFixed(1)} stars</span><strong>{rating.count}</strong></li>)}</ul> : <p>No personal ratings yet.</p>}</section></div><section className="analytics-card activity-card"><h2>Activity by day</h2><p>Each square is a calendar day in the selected time zone. Darker squares have no logged time.</p><div className="activity-grid" role="img" aria-label={`${activity.data.daily.length} active days in the selected range`} >{daysInRange(from, to).map((day) => <span key={day} className={daily.has(day) ? 'active-day' : ''} title={`${day}: ${daily.get(day) ?? 0} minutes`} />)}</div><details><summary>View daily activity as a table</summary><table><thead><tr><th>Date</th><th>Minutes</th><th>Sessions</th></tr></thead><tbody>{activity.data.daily.map((day) => <tr key={day.day}><td>{day.day}</td><td>{day.minutes}</td><td>{day.sessions}</td></tr>)}</tbody></table></details></section></>}
  </div>;
}
