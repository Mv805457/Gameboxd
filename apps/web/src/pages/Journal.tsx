import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../auth';
import { ErrorNotice } from '../components';

type JournalSession = {
  id: string;
  playedAt: string;
  durationMin: number;
  platform: string | null;
  notes: string | null;
  progress: number | null;
  milestone: string | null;
  entryId: string;
  game: { rawgId: number; name: string; coverUrl: string | null };
};
type Journal = {
  from: string;
  to: string;
  timeZone: string;
  sessions: JournalSession[];
  milestones: {
    id: string;
    playedAt: string;
    milestone: string;
    game: { rawgId: number; name: string };
  }[];
  days: { day: string; minutes: number; sessions: number }[];
  months: { month: string; minutes: number; sessions: number }[];
  totalMinutes: number;
  sessionCount: number;
};
type CalendarData = {
  month: string;
  firstWeekday: number;
  daysInMonth: number;
  days: { day: string; minutes: number; sessions: number; games: string[] }[];
  totalMinutes: number;
};

function timeLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`;
}
function monthBounds(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(last).padStart(2, '0')}`,
  };
}
function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function Journal() {
  const { call, user, loading } = useAuth();
  const [month, setMonth] = useState(currentMonth);
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const bounds = monthBounds(month);
  const journal = useQuery({
    queryKey: ['journal', user?.id, month, timeZone],
    queryFn: ({ signal }) =>
      call<Journal>(
        `/journal?from=${bounds.from}&to=${bounds.to}&timeZone=${encodeURIComponent(timeZone)}`,
        {
          authenticated: true,
          signal,
        },
      ),
    enabled: Boolean(user),
  });
  const calendar = useQuery({
    queryKey: ['journal-calendar', user?.id, month, timeZone],
    queryFn: ({ signal }) =>
      call<CalendarData>(
        `/journal/calendar?month=${month}&timeZone=${encodeURIComponent(timeZone)}`,
        {
          authenticated: true,
          signal,
        },
      ),
    enabled: Boolean(user),
  });

  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading journal…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in to open your journal</h1>
          <p>Your gameplay calendar and session history live here.</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );

  const byDay = new Map((calendar.data?.days ?? []).map((day) => [day.day, day]));
  const monthGames = new Map<string, number>();
  for (const day of calendar.data?.days ?? []) {
    for (const name of day.games) monthGames.set(name, (monthGames.get(name) ?? 0) + 1);
  }
  const topGame = [...monthGames].sort((a, b) => b[1] - a[1])[0]?.[0];

  return (
    <div className="page-wrap journal-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> YOUR GAMEPLAY STORY
        </div>
        <div className="page-heading-line">
          <div>
            <h1>
              Journal<span>.</span>
            </h1>
            <p>Every session, milestone, and month in one calendar.</p>
          </div>
          <div className="journal-month-nav">
            <button
              type="button"
              className="icon-button"
              aria-label="Previous month"
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft size={18} />
            </button>
            <label>
              <span className="sr-only">Month</span>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
            <button
              type="button"
              className="icon-button"
              aria-label="Next month"
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {(journal.error || calendar.error) && (
        <ErrorNotice
          message={(journal.error ?? calendar.error)?.message ?? 'Could not load journal.'}
          retry={() => {
            void journal.refetch();
            void calendar.refetch();
          }}
        />
      )}

      {calendar.data && (
        <section className="analytics-card journal-calendar-card">
          <div className="journal-calendar-head">
            <h2>
              <CalendarDays size={18} /> {month}
            </h2>
            <span>
              {timeLabel(calendar.data.totalMinutes)} across {calendar.data.days.length}{' '}
              {calendar.data.days.length === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div
            className="journal-calendar"
            role="grid"
            aria-label={`Gameplay calendar for ${month}`}
          >
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
              <div className="journal-weekday" key={label} role="columnheader">
                {label}
              </div>
            ))}
            {Array.from({ length: calendar.data.firstWeekday }, (_, index) => (
              <div className="journal-cell empty" key={`pad-${index}`} />
            ))}
            {Array.from({ length: calendar.data.daysInMonth }, (_, index) => {
              const dayNumber = index + 1;
              const key = `${month}-${String(dayNumber).padStart(2, '0')}`;
              const entry = byDay.get(key);
              return (
                <div
                  key={key}
                  className={`journal-cell ${entry ? 'has-activity' : ''}`}
                  role="gridcell"
                  title={
                    entry ? `${timeLabel(entry.minutes)} · ${entry.games.join(', ')}` : undefined
                  }
                >
                  <span>{dayNumber}</span>
                  {entry && <small>{timeLabel(entry.minutes)}</small>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {journal.data && (
        <>
          <div className="stats-strip">
            <div>
              <span>TIME THIS MONTH</span>
              <strong>{timeLabel(journal.data.totalMinutes)}</strong>
            </div>
            <div>
              <span>SESSIONS</span>
              <strong>{journal.data.sessionCount}</strong>
            </div>
            <div>
              <span>MILESTONES</span>
              <strong>{journal.data.milestones.length}</strong>
            </div>
            <div>
              <span>TOP GAME</span>
              <strong>{topGame ?? '—'}</strong>
            </div>
          </div>

          <div className="journal-columns">
            <section className="analytics-card">
              <h2>Session history</h2>
              {journal.data.sessions.length ? (
                <div className="notification-list" style={{ marginTop: 0 }}>
                  {journal.data.sessions.map((session) => (
                    <article className="notification-row" key={session.id}>
                      <div>
                        <p>
                          <Link to={`/games/${session.game.rawgId}`}>{session.game.name}</Link> ·{' '}
                          <strong>{timeLabel(session.durationMin)}</strong>
                        </p>
                        <span>
                          {new Date(session.playedAt).toLocaleString()}
                          {session.platform ? ` · ${session.platform}` : ''}
                          {session.progress !== null ? ` · ${session.progress}%` : ''}
                        </span>
                        {session.milestone && (
                          <p className="journal-milestone">🏁 {session.milestone}</p>
                        )}
                        {session.notes && <p>{session.notes}</p>}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <h3>No sessions this month</h3>
                  <p>Log playtime from any game in your library to fill the calendar.</p>
                  <Link className="button button-outline button-small" to="/library">
                    Open my library
                  </Link>
                </div>
              )}
            </section>
            <aside className="analytics-card">
              <h2>Milestones</h2>
              {journal.data.milestones.length ? (
                <ul className="journal-milestones">
                  {journal.data.milestones.map((milestone) => (
                    <li key={milestone.id}>
                      <strong>{milestone.game.name}</strong>
                      <span>{milestone.milestone}</span>
                      <small>{new Date(milestone.playedAt).toLocaleDateString()}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Add a milestone when you log a session to celebrate key moments.</p>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
