import { Link } from 'react-router-dom';
import { Gamepad2, Star } from 'lucide-react';
import type { Game } from './types';

export function Artwork({
  src,
  name,
  className = '',
}: {
  src: string | null;
  name: string;
  className?: string;
}) {
  return (
    <div className={`artwork ${className}`}>
      {src ? (
        <img src={src} alt="" loading="lazy" />
      ) : (
        <div className="artwork-fallback" aria-hidden="true">
          <Gamepad2 size={32} />
          <span>{name.slice(0, 1)}</span>
        </div>
      )}
    </div>
  );
}
export function GameCard({ game, onNavigate }: { game: Game; onNavigate?: () => void }) {
  return (
    <Link className="game-card" to={`/games/${game.externalId}`} onClick={onNavigate}>
      <Artwork src={game.coverUrl} name={game.name} />
      <div className="game-card-copy">
        <div className="game-card-title">
          <h3>{game.name}</h3>
          {game.externalRating !== null && game.externalRating > 0 && (
            <span
              className="external-rating"
              aria-label={`RAWG rating ${game.externalRating} out of 5`}
            >
              <Star size={13} fill="currentColor" /> {game.externalRating.toFixed(1)}
            </span>
          )}
        </div>
        <p>
          {game.genres
            .slice(0, 2)
            .map((genre) => genre.name)
            .join(' · ') || 'Game'}{' '}
          <span aria-hidden="true"> / </span> {game.released?.slice(0, 4) || 'Release TBA'}
        </p>
      </div>
    </Link>
  );
}
export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="notice notice-error" role="alert">
      <p>{message}</p>
      {retry && (
        <button type="button" className="button button-outline button-small" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function GameSkeletons() {
  return (
    <div className="game-grid" aria-label="Loading games" role="status">
      {Array.from({ length: 8 }, (_, index) => (
        <div className="skeleton-card" key={index}>
          <div className="skeleton skeleton-art" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-short" />
        </div>
      ))}
    </div>
  );
}
