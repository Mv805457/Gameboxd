import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth';
import { ErrorNotice, GameCard, GameSkeletons } from '../components';
import type { Game } from '../types';

type Recommendations = {
  items: { game: Game; score: number; explanation: string }[];
  personalized: boolean;
  evidenceGames: number;
};
export default function RecommendationsPage() {
  const { call, user, loading } = useAuth();
  const recommendations = useQuery({
    queryKey: ['recommendations', user?.id],
    queryFn: ({ signal }) =>
      call<Recommendations>('/recommendations', { authenticated: true, signal }),
    enabled: Boolean(user),
  });
  if (loading)
    return (
      <div className="page-wrap loading-page" role="status">
        Loading recommendations…
      </div>
    );
  if (!user)
    return (
      <div className="page-wrap page-space">
        <div className="empty-state">
          <h1>Sign in for recommendations</h1>
          <p>Rate or favorite games in your library to shape your suggestions.</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page-wrap recommendations-page">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" /> YOUR NEXT ADVENTURE
        </div>
        <h1>
          Picked for you<span>.</span>
        </h1>
        <p>
          {recommendations.data?.personalized
            ? `Based on genres from ${recommendations.data.evidenceGames} of your rated or favorite games.`
            : 'Start with popular games. Rate or favorite games to make this list your own.'}
        </p>
      </div>
      {recommendations.isPending ? (
        <GameSkeletons />
      ) : recommendations.error ? (
        <ErrorNotice
          message={recommendations.error.message}
          retry={() => void recommendations.refetch()}
        />
      ) : recommendations.data.items.length ? (
        <div className="game-grid recommendation-grid">
          {recommendations.data.items.map(({ game, explanation }) => (
            <div key={game.externalId}>
              <GameCard game={game} />
              <p className="recommendation-reason">{explanation}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state library-empty">
          <h3>No suggestions right now</h3>
          <p>Try again later as the catalogue changes.</p>
        </div>
      )}
    </div>
  );
}
